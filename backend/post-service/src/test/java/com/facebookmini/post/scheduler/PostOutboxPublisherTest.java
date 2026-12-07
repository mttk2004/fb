package com.facebookmini.post.scheduler;

import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.event.NotificationType;
import com.facebookmini.common.event.PostSearchAction;
import com.facebookmini.common.event.PostSearchEvent;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.outbox.OutboxStatus;
import com.facebookmini.common.outbox.OutboxTriggerEvent;
import com.facebookmini.post.entity.PostOutboxEvent;
import com.facebookmini.post.repository.PostOutboxEventRepository;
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
class PostOutboxPublisherTest {

    @Mock
    private PostOutboxEventRepository outboxEventRepository;
    @Mock
    private KafkaTemplate<String, Object> kafkaTemplate;
    @Mock
    private TransactionTemplate transactionTemplate;

    private ObjectMapper objectMapper;
    private PostOutboxPublisher publisher;

    @SuppressWarnings("unchecked")
    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());
        publisher = new PostOutboxPublisher(outboxEventRepository, kafkaTemplate, objectMapper, transactionTemplate);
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
    @DisplayName("publishPendingEvents exits cleanly when batch is empty")
    void publishPendingEvents_emptyBatch() {
        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(Collections.emptyList());

        publisher.onTransactionCommitted(new OutboxTriggerEvent("POST", "p-1"));

        verify(kafkaTemplate, never()).send(anyString(), any(), any());
    }

    @Test
    @DisplayName("publishes POST_SEARCH and NOTIFICATION events to Kafka and marks as sent")
    void publishPendingEvents_successBothTypes() throws Exception {
        PostSearchEvent searchPayload = new PostSearchEvent("p-1", "u-1", "Hello", "PUBLIC", PostSearchAction.CREATED, Instant.now());
        PostOutboxEvent e1 = new PostOutboxEvent();
        e1.setId("evt-1");
        e1.setEventType(OutboxEventType.POST_SEARCH.name());
        e1.setPayload(objectMapper.writeValueAsString(searchPayload));

        NotificationEvent notifPayload = new NotificationEvent(null, "u-2", "u-1", "Kiet", null, NotificationType.LIKE, "p-1", "liked");
        PostOutboxEvent e2 = new PostOutboxEvent();
        e2.setId("evt-2");
        e2.setEventType(OutboxEventType.NOTIFICATION.name());
        e2.setPayload(objectMapper.writeValueAsString(notifPayload));

        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(List.of(e1, e2));
        when(outboxEventRepository.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));
        when(kafkaTemplate.send(anyString(), anyString(), any()))
                .thenReturn(CompletableFuture.completedFuture(mock(SendResult.class)));

        publisher.publishPendingEvents();

        verify(kafkaTemplate).send(eq(KafkaTopicConstants.POST_SEARCH), eq("p-1"), any(PostSearchEvent.class));

        ArgumentCaptor<NotificationEvent> notifCaptor = ArgumentCaptor.forClass(NotificationEvent.class);
        verify(kafkaTemplate).send(eq(KafkaTopicConstants.NOTIFICATION), eq("u-2"), notifCaptor.capture());
        assertThat(notifCaptor.getValue().eventId()).isEqualTo("evt-2");

        verify(outboxEventRepository).markAsSent(eq("evt-1"), any(Instant.class));
        verify(outboxEventRepository).markAsSent(eq("evt-2"), any(Instant.class));
    }

    @Test
    @DisplayName("moves poison-pill JSON event directly to DEAD_LETTER without aborting batch")
    void publishPendingEvents_poisonPillMovesToDeadLetter() {
        PostOutboxEvent badEvent = new PostOutboxEvent();
        badEvent.setId("evt-bad");
        badEvent.setEventType(OutboxEventType.POST_SEARCH.name());
        badEvent.setPayload("{invalid-json");
        badEvent.setRetryCount(0);

        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(List.of(badEvent));
        when(outboxEventRepository.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));
        when(outboxEventRepository.findById("evt-bad")).thenReturn(Optional.of(badEvent));

        publisher.publishPendingEvents();

        assertThat(badEvent.getStatus()).isEqualTo(OutboxStatus.DEAD_LETTER.name());
        assertThat(badEvent.getRetryCount()).isEqualTo(1);
        verify(outboxEventRepository).save(badEvent);
    }

    @Test
    @DisplayName("retries Kafka failure back to PENDING until MAX_RETRIES then marks DEAD_LETTER")
    void publishPendingEvents_kafkaFailureRetryAndDeadLetter() throws Exception {
        PostSearchEvent searchPayload = new PostSearchEvent("p-1", "u-1", "Hi", "PUBLIC", PostSearchAction.CREATED, Instant.now());
        String json = objectMapper.writeValueAsString(searchPayload);

        // Retry 1 -> PENDING
        PostOutboxEvent retryable = new PostOutboxEvent();
        retryable.setId("evt-retry");
        retryable.setEventType(OutboxEventType.POST_SEARCH.name());
        retryable.setPayload(json);
        retryable.setRetryCount(0);

        when(outboxEventRepository.findPendingEventsForProcessing(any(Instant.class), eq(50)))
                .thenReturn(List.of(retryable));
        when(outboxEventRepository.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));
        when(outboxEventRepository.findById("evt-retry")).thenReturn(Optional.of(retryable));
        when(kafkaTemplate.send(anyString(), anyString(), any()))
                .thenReturn(CompletableFuture.failedFuture(new RuntimeException("Kafka down")));

        publisher.publishPendingEvents();
        assertThat(retryable.getStatus()).isEqualTo(OutboxStatus.PENDING.name());
        assertThat(retryable.getRetryCount()).isEqualTo(1);

        // Retry 3 -> DEAD_LETTER
        retryable.setRetryCount(2);
        publisher.publishPendingEvents();
        assertThat(retryable.getStatus()).isEqualTo(OutboxStatus.DEAD_LETTER.name());
        assertThat(retryable.getRetryCount()).isEqualTo(3);
    }

    @Test
    @DisplayName("cleanupOldSentEvents deletes sent records older than retention period")
    void cleanupOldSentEvents_deletesOldRecords() {
        when(outboxEventRepository.deleteSentEventsBefore(any(Instant.class))).thenReturn(5);

        publisher.cleanupOldSentEvents();

        verify(outboxEventRepository).deleteSentEventsBefore(any(Instant.class));
    }
}
