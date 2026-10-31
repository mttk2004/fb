package com.facebookmini.post.scheduler;

import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.constant.ScheduleConstants;
import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.event.PostSearchEvent;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.outbox.OutboxStatus;
import com.facebookmini.common.outbox.OutboxTriggerEvent;
import com.facebookmini.post.entity.PostOutboxEvent;
import com.facebookmini.post.repository.PostOutboxEventRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

@Component
@RequiredArgsConstructor
@Slf4j
public class PostOutboxPublisher {

    private final PostOutboxEventRepository outboxEventRepository;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final ObjectMapper objectMapper;
    private final TransactionTemplate transactionTemplate;

    @Value("${application.outbox.retention:7d}")
    private Duration retentionPeriod;

    private static final int BATCH_SIZE = 50;
    private static final int MAX_RETRIES = 3;
    private static final Duration STALE_LOCK_TIMEOUT = Duration.ofMinutes(1);
    private static final long KAFKA_ACK_TIMEOUT_SECONDS = 5L;
    private final AtomicBoolean isPublishing = new AtomicBoolean(false);

    /**
     * Kích hoạt tức thì ngay sau khi Database transaction commit thành công (< 5ms).
     */
    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onTransactionCommitted(OutboxTriggerEvent event) {
        publishPendingEvents();
    }

    /**
     * Lưới cứu hộ định kỳ (Safety Net): Quét database mỗi 2 giây phòng trường hợp Kafka sập tạm thời hoặc restart pod.
     */
    @Scheduled(fixedDelay = ScheduleConstants.FIXED_DELAY_OUTBOX_POLLING_MS)
    public void publishPendingEvents() {
        if (!isPublishing.compareAndSet(false, true)) {
            return;
        }
        try {
            // Giai đoạn 1 (Tx ngắn): Khóa batch và cập nhật SENDING, commit ngay để giải phóng kết nối DB
            List<PostOutboxEvent> pendingEvents = transactionTemplate.execute(status -> {
                Instant staleThreshold = Instant.now().minus(STALE_LOCK_TIMEOUT);
                List<PostOutboxEvent> batch = outboxEventRepository.findPendingEventsForProcessing(staleThreshold, BATCH_SIZE);
                if (batch.isEmpty()) {
                    return Collections.emptyList();
                }
                for (PostOutboxEvent event : batch) {
                    event.setStatus(OutboxStatus.SENDING.name());
                    event.setProcessedAt(Instant.now());
                }
                return outboxEventRepository.saveAll(batch);
            });

            if (pendingEvents == null || pendingEvents.isEmpty()) {
                return;
            }

            // Giai đoạn 2 (Non-blocking I/O): Gửi Kafka ngoài DB Transaction -> HikariCP không bị chiếm dụng
            for (PostOutboxEvent event : pendingEvents) {
                boolean isKafkaError = processSingleEvent(event);
                if (isKafkaError) {
                    log.warn("Kafka broker gặp sự cố, tạm dừng mẻ xử lý post outbox");
                    break;
                }
            }
        } finally {
            isPublishing.set(false);
        }
    }

    private boolean processSingleEvent(PostOutboxEvent event) {
        try {
            if (OutboxEventType.POST_SEARCH.name().equals(event.getEventType())) {
                PostSearchEvent searchEvent = objectMapper.readValue(
                        event.getPayload(),
                        PostSearchEvent.class
                );
                kafkaTemplate.send(
                        KafkaTopicConstants.POST_SEARCH,
                        searchEvent.postId(),
                        searchEvent
                ).get(KAFKA_ACK_TIMEOUT_SECONDS, TimeUnit.SECONDS);

            } else if (OutboxEventType.NOTIFICATION.name().equals(event.getEventType())) {
                NotificationEvent notifEvent = objectMapper.readValue(
                        event.getPayload(),
                        NotificationEvent.class
                );
                if (notifEvent.eventId() == null || notifEvent.eventId().isBlank()) {
                    notifEvent = notifEvent.withEventId(event.getId());
                }
                kafkaTemplate.send(
                        KafkaTopicConstants.NOTIFICATION,
                        notifEvent.recipientId(),
                        notifEvent
                ).get(KAFKA_ACK_TIMEOUT_SECONDS, TimeUnit.SECONDS);
            }

            // Giai đoạn 3 (Tx ngắn độc lập): Đánh dấu thành công trực tiếp bằng 1 câu UPDATE
            transactionTemplate.executeWithoutResult(status ->
                    outboxEventRepository.markAsSent(event.getId(), Instant.now())
            );

            log.info("Đã gửi Post Outbox Event thành công: id={}, type={}", event.getId(), event.getEventType());
            return false;

        } catch (JsonProcessingException e) {
            log.error("Dữ liệu Post Outbox Event bị hỏng (Poison Pill): id={}", event.getId(), e);
            handleFailure(event.getId(), e.getMessage(), true);
            return false;

        } catch (Exception e) {
            log.error("Gửi Post Outbox Event sang Kafka thất bại: id={}", event.getId(), e);
            handleFailure(event.getId(), e.getMessage(), false);
            return true;
        }
    }

    private void handleFailure(String eventId, String errorMessage, boolean isPoisonPill) {
        transactionTemplate.executeWithoutResult(status -> {
            outboxEventRepository.findById(eventId).ifPresent(record -> {
                int currentRetries = record.getRetryCount() + 1;
                record.setRetryCount(currentRetries);
                record.setErrorMessage(errorMessage);

                if (isPoisonPill || currentRetries >= MAX_RETRIES) {
                    record.setStatus(OutboxStatus.DEAD_LETTER.name());
                    log.warn("Post Event {} chuyển sang DEAD_LETTER sau {} lần thử", record.getId(), currentRetries);
                } else {
                    record.setStatus(OutboxStatus.PENDING.name());
                }

                outboxEventRepository.save(record);
            });
        });
    }

    /**
     * Dọn dẹp định kỳ các bản ghi Outbox đã gửi thành công quá 7 ngày để tránh phình to database.
     */
    @Scheduled(cron = ScheduleConstants.CRON_DAILY_3AM)
    public void cleanupOldSentEvents() {
        Instant retentionThreshold = Instant.now().minus(retentionPeriod);
        transactionTemplate.executeWithoutResult(status -> {
            int deletedCount = outboxEventRepository.deleteSentEventsBefore(retentionThreshold);
            if (deletedCount > 0) {
                log.info("Đã dọn dẹp {} sự kiện Outbox đã gửi thành công trước {}", deletedCount, retentionThreshold);
            }
        });
    }
}
