package com.facebookmini.user.scheduler;

import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.event.UserProfileUpdatedEvent;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.outbox.OutboxStatus;
import com.facebookmini.common.outbox.OutboxTriggerEvent;
import com.facebookmini.user.entity.UserOutboxEvent;
import com.facebookmini.user.repository.UserOutboxEventRepository;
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
class UserOutboxPublisherTest {

    @Mock
    private UserOutboxEventRepository outboxEventRepository;
    @Mock
    private KafkaTemplate<String, Object> kafkaTemplate;
    @Mock
    private TransactionTemplate transactionTemplate;

    private ObjectMapper objectMapper;
    private UserOutboxPublisher publisher;

    @SuppressWarnings("unchecked")
    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());
        publisher = new UserOutboxPublisher(outboxEventRepository, kafkaTemplate, objectMapper, transactionTemplate);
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
    @DisplayName("exits when pending batch is empty")
    void emptyBatch() {
        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(Collections.emptyList());

        publisher.onTransactionCommitted(new OutboxTriggerEvent("USER", "u-1"));

        verify(kafkaTemplate, never()).send(anyString(), any(), any());
    }

    @Test
    @DisplayName("publishes USER_PROFILE_UPDATED event to Kafka and marks as sent")
    void publishProfileUpdated_success() throws Exception {
        UserProfileUpdatedEvent payload = new UserProfileUpdatedEvent("u-1", "kiet", "Tuấn Kiệt", "https://cdn/a.png", true);
        UserOutboxEvent event = new UserOutboxEvent();
        event.setId("u-evt-1");
        event.setEventType(OutboxEventType.USER_PROFILE_UPDATED.name());
        event.setPayload(objectMapper.writeValueAsString(payload));

        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(List.of(event));
        when(outboxEventRepository.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));
        when(kafkaTemplate.send(anyString(), anyString(), any()))
                .thenReturn(CompletableFuture.completedFuture(mock(SendResult.class)));

        publisher.publishPendingEvents();

        verify(kafkaTemplate).send(eq(KafkaTopicConstants.USER_PROFILE_UPDATED), eq("u-1"), any(UserProfileUpdatedEvent.class));
        verify(outboxEventRepository).markAsSent(eq("u-evt-1"), any(Instant.class));
    }

    @Test
    @DisplayName("handles poison pill JSON and Kafka failure retries -> DEAD_LETTER")
    void poisonPillAndKafkaRetry() throws Exception {
        UserOutboxEvent bad = new UserOutboxEvent();
        bad.setId("u-bad");
        bad.setEventType(OutboxEventType.USER_PROFILE_UPDATED.name());
        bad.setPayload("{broken");
        bad.setRetryCount(0);

        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(List.of(bad));
        when(outboxEventRepository.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));
        when(outboxEventRepository.findById("u-bad")).thenReturn(Optional.of(bad));

        publisher.publishPendingEvents();
        assertThat(bad.getStatus()).isEqualTo(OutboxStatus.DEAD_LETTER.name());

        UserProfileUpdatedEvent payload = new UserProfileUpdatedEvent("u-1", "kiet", "Kiet", null, false);
        UserOutboxEvent failKafka = new UserOutboxEvent();
        failKafka.setId("u-fail");
        failKafka.setEventType(OutboxEventType.USER_PROFILE_UPDATED.name());
        failKafka.setPayload(objectMapper.writeValueAsString(payload));
        failKafka.setRetryCount(0);

        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(List.of(failKafka));
        when(outboxEventRepository.findById("u-fail")).thenReturn(Optional.of(failKafka));
        when(kafkaTemplate.send(anyString(), anyString(), any()))
                .thenReturn(CompletableFuture.failedFuture(new RuntimeException("Kafka unavailable")));

        publisher.publishPendingEvents();
        assertThat(failKafka.getStatus()).isEqualTo(OutboxStatus.PENDING.name());
        assertThat(failKafka.getRetryCount()).isEqualTo(1);

        failKafka.setRetryCount(2);
        publisher.publishPendingEvents();
        assertThat(failKafka.getStatus()).isEqualTo(OutboxStatus.DEAD_LETTER.name());
        assertThat(failKafka.getRetryCount()).isEqualTo(3);
    }

    @Test
    @DisplayName("cleanupOldSentEvents deletes sent records before retention threshold")
    void cleanupOldSentEvents() {
        when(outboxEventRepository.deleteSentEventsBefore(any(Instant.class))).thenReturn(2);
        publisher.cleanupOldSentEvents();
        verify(outboxEventRepository).deleteSentEventsBefore(any(Instant.class));
    }
}
