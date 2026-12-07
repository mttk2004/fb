package com.facebookmini.auth.scheduler;

import com.facebookmini.auth.entity.OutboxEvent;
import com.facebookmini.auth.repository.OutboxEventRepository;
import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.event.UserRegisteredEvent;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.outbox.OutboxStatus;
import com.facebookmini.common.outbox.OutboxTriggerEvent;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OutboxPublisherTest {

    @Mock
    private OutboxEventRepository outboxEventRepository;
    @Mock
    private KafkaTemplate<String, Object> kafkaTemplate;
    @Mock
    private TransactionTemplate transactionTemplate;

    private ObjectMapper objectMapper;
    private OutboxPublisher publisher;

    @SuppressWarnings("unchecked")
    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());
        publisher = new OutboxPublisher(outboxEventRepository, kafkaTemplate, objectMapper, transactionTemplate);
        ReflectionTestUtils.setField(publisher, "retentionPeriod", Duration.ofDays(7));

        lenient().when(transactionTemplate.execute(any(TransactionCallback.class))).thenAnswer(inv -> {
            TransactionCallback<?> cb = inv.getArgument(0);
            return cb.doInTransaction(mock(TransactionStatus.class));
        });
        lenient().doAnswer(inv -> {
            Consumer<TransactionStatus> cb = inv.getArgument(0);
            cb.accept(mock(TransactionStatus.class));
            return null;
        }).when(transactionTemplate).executeWithoutResult(any());
    }

    @Test
    @DisplayName("exits when pending auth outbox batch is empty")
    void emptyBatch() {
        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(Collections.emptyList());

        publisher.onTransactionCommitted(new OutboxTriggerEvent("AUTH", "u-1"));

        verify(kafkaTemplate, never()).send(anyString(), any(), any());
    }

    @Test
    @DisplayName("publishes USER_REGISTERED event to Kafka and marks as sent")
    void publishUserRegistered_success() throws Exception {
        UserRegisteredEvent payload = new UserRegisteredEvent("u-1", "orbi_dev", "dev@orbi.vn", "Orbi Dev");
        OutboxEvent event = new OutboxEvent();
        event.setId("a-evt-1");
        event.setAggregateId("u-1");
        event.setEventType(OutboxEventType.USER_REGISTERED.name());
        event.setPayload(objectMapper.writeValueAsString(payload));

        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(List.of(event));
        when(outboxEventRepository.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));
        when(kafkaTemplate.send(anyString(), anyString(), any()))
                .thenReturn(CompletableFuture.completedFuture(mock(SendResult.class)));

        publisher.publishPendingEvents();

        verify(kafkaTemplate).send(eq(KafkaTopicConstants.USER_REGISTERED), eq("u-1"), any(UserRegisteredEvent.class));
        verify(outboxEventRepository).markAsSent(eq("a-evt-1"), any(Instant.class));
    }

    @Test
    @DisplayName("handles poison pill JSON and Kafka failure retry -> DEAD_LETTER")
    void poisonPillAndKafkaRetry() throws Exception {
        OutboxEvent bad = new OutboxEvent();
        bad.setId("a-bad");
        bad.setEventType(OutboxEventType.USER_REGISTERED.name());
        bad.setPayload("{corrupt");
        bad.setRetryCount(0);

        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(List.of(bad));
        when(outboxEventRepository.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));
        when(outboxEventRepository.findById("a-bad")).thenReturn(Optional.of(bad));

        publisher.publishPendingEvents();
        assertThat(bad.getStatus()).isEqualTo(OutboxStatus.DEAD_LETTER.name());

        UserRegisteredEvent payload = new UserRegisteredEvent("u-2", "orbi2", "u2@orbi.vn", "Orbi Two");
        OutboxEvent kafkaFail = new OutboxEvent();
        kafkaFail.setId("a-fail");
        kafkaFail.setAggregateId("u-2");
        kafkaFail.setEventType(OutboxEventType.USER_REGISTERED.name());
        kafkaFail.setPayload(objectMapper.writeValueAsString(payload));
        kafkaFail.setRetryCount(0);

        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(List.of(kafkaFail));
        when(outboxEventRepository.findById("a-fail")).thenReturn(Optional.of(kafkaFail));
        when(kafkaTemplate.send(anyString(), anyString(), any()))
                .thenReturn(CompletableFuture.failedFuture(new RuntimeException("Kafka timeout")));

        publisher.publishPendingEvents();
        assertThat(kafkaFail.getStatus()).isEqualTo(OutboxStatus.PENDING.name());
        assertThat(kafkaFail.getRetryCount()).isEqualTo(1);

        kafkaFail.setRetryCount(2);
        publisher.publishPendingEvents();
        assertThat(kafkaFail.getStatus()).isEqualTo(OutboxStatus.DEAD_LETTER.name());
    }

    @Test
    @DisplayName("cleanupOldSentEvents removes expired sent rows")
    void cleanupOldSentEvents() {
        when(outboxEventRepository.deleteSentEventsBefore(any(Instant.class))).thenReturn(4);
        publisher.cleanupOldSentEvents();
        verify(outboxEventRepository).deleteSentEventsBefore(any(Instant.class));
    }
}
