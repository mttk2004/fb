package com.facebookmini.friendship.scheduler;

import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.event.FriendshipAction;
import com.facebookmini.common.event.FriendshipChangedEvent;
import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.event.NotificationType;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.outbox.OutboxStatus;
import com.facebookmini.common.outbox.OutboxTriggerEvent;
import com.facebookmini.friendship.entity.FriendshipOutboxEvent;
import com.facebookmini.friendship.repository.FriendshipOutboxEventRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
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
class FriendshipOutboxPublisherTest {

    @Mock
    private FriendshipOutboxEventRepository outboxEventRepository;
    @Mock
    private KafkaTemplate<String, Object> kafkaTemplate;
    @Mock
    private TransactionTemplate transactionTemplate;

    private ObjectMapper objectMapper;
    private FriendshipOutboxPublisher publisher;

    @SuppressWarnings("unchecked")
    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());
        publisher = new FriendshipOutboxPublisher(outboxEventRepository, kafkaTemplate, objectMapper, transactionTemplate);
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
    @DisplayName("exits quietly when no pending friendship outbox events exist")
    void emptyBatch() {
        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(Collections.emptyList());

        publisher.onTransactionCommitted(new OutboxTriggerEvent("FRIENDSHIP", "u-1"));

        verify(kafkaTemplate, never()).send(anyString(), any(), any());
    }

    @Test
    @DisplayName("publishes FRIENDSHIP_CHANGED and NOTIFICATION events to Kafka and marks as sent")
    void publishBothEventTypes_success() throws Exception {
        FriendshipChangedEvent changed = new FriendshipChangedEvent("u-1", "u-2", FriendshipAction.FRIENDED);
        FriendshipOutboxEvent e1 = new FriendshipOutboxEvent();
        e1.setId("f-evt-1");
        e1.setAggregateId("u-1");
        e1.setEventType(OutboxEventType.FRIENDSHIP_CHANGED.name());
        e1.setPayload(objectMapper.writeValueAsString(changed));

        NotificationEvent notif = new NotificationEvent(null, "u-2", "u-1", "Kiet", null, NotificationType.FRIEND_REQUEST, "fs-1", "sent");
        FriendshipOutboxEvent e2 = new FriendshipOutboxEvent();
        e2.setId("f-evt-2");
        e2.setEventType(OutboxEventType.NOTIFICATION.name());
        e2.setPayload(objectMapper.writeValueAsString(notif));

        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(List.of(e1, e2));
        when(outboxEventRepository.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));
        when(kafkaTemplate.send(anyString(), anyString(), any()))
                .thenReturn(CompletableFuture.completedFuture(mock(SendResult.class)));

        publisher.publishPendingEvents();

        verify(kafkaTemplate).send(eq(KafkaTopicConstants.FRIENDSHIP_CHANGED), eq("u-1"), any(FriendshipChangedEvent.class));
        ArgumentCaptor<NotificationEvent> notifCaptor = ArgumentCaptor.forClass(NotificationEvent.class);
        verify(kafkaTemplate).send(eq(KafkaTopicConstants.NOTIFICATION), eq("u-2"), notifCaptor.capture());
        assertThat(notifCaptor.getValue().eventId()).isEqualTo("f-evt-2");

        verify(outboxEventRepository).markAsSent(eq("f-evt-1"), any(Instant.class));
        verify(outboxEventRepository).markAsSent(eq("f-evt-2"), any(Instant.class));
    }

    @Test
    @DisplayName("moves poison-pill JSON to DEAD_LETTER and retries Kafka failures up to MAX_RETRIES")
    void poisonPillAndKafkaFailure() throws Exception {
        FriendshipOutboxEvent bad = new FriendshipOutboxEvent();
        bad.setId("f-bad");
        bad.setEventType(OutboxEventType.FRIENDSHIP_CHANGED.name());
        bad.setPayload("{not-json");
        bad.setRetryCount(0);

        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(List.of(bad));
        when(outboxEventRepository.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));
        when(outboxEventRepository.findById("f-bad")).thenReturn(Optional.of(bad));

        publisher.publishPendingEvents();
        assertThat(bad.getStatus()).isEqualTo(OutboxStatus.DEAD_LETTER.name());

        FriendshipChangedEvent changed = new FriendshipChangedEvent("u-1", "u-2", FriendshipAction.BLOCKED);
        FriendshipOutboxEvent kafkaFail = new FriendshipOutboxEvent();
        kafkaFail.setId("f-fail");
        kafkaFail.setAggregateId(null);
        kafkaFail.setEventType(OutboxEventType.FRIENDSHIP_CHANGED.name());
        kafkaFail.setPayload(objectMapper.writeValueAsString(changed));
        kafkaFail.setRetryCount(0);

        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(List.of(kafkaFail));
        when(outboxEventRepository.findById("f-fail")).thenReturn(Optional.of(kafkaFail));
        when(kafkaTemplate.send(anyString(), anyString(), any()))
                .thenReturn(CompletableFuture.failedFuture(new RuntimeException("Broker down")));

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
        when(outboxEventRepository.deleteSentEventsBefore(any(Instant.class))).thenReturn(3);
        publisher.cleanupOldSentEvents();
        verify(outboxEventRepository).deleteSentEventsBefore(any(Instant.class));
    }
}
