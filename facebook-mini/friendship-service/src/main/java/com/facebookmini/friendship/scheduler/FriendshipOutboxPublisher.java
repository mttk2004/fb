package com.facebookmini.friendship.scheduler;

import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.constant.ScheduleConstants;
import com.facebookmini.common.event.FriendshipChangedEvent;
import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.outbox.OutboxStatus;
import com.facebookmini.common.outbox.OutboxTriggerEvent;
import com.facebookmini.friendship.entity.FriendshipOutboxEvent;
import com.facebookmini.friendship.repository.FriendshipOutboxEventRepository;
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
public class FriendshipOutboxPublisher {

    private final FriendshipOutboxEventRepository outboxEventRepository;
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
     * Kích hoạt tức thì ngay sau khi Database transaction commit thành công.
     * Đem lại độ trễ cực thấp (< 5ms) mà vẫn đảm bảo tính bền vững 100%.
     */
    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onTransactionCommitted(OutboxTriggerEvent event) {
        publishPendingEvents();
    }

    /**
     * Lưới cứu hộ định kỳ (Safety Net): Quét database mỗi 2 giây phòng trường hợp Kafka bị lag, sập tạm thời
     * hoặc node bị restart giữa chừng.
     */
    @Scheduled(fixedDelay = ScheduleConstants.FIXED_DELAY_OUTBOX_POLLING_MS)
    public void publishPendingEvents() {
        if (!isPublishing.compareAndSet(false, true)) {
            return;
        }
        try {
            // Giai đoạn 1 (Tx ngắn): Khóa batch và cập nhật SENDING, commit ngay để giải phóng kết nối DB
            List<FriendshipOutboxEvent> pendingEvents = transactionTemplate.execute(status -> {
                Instant staleThreshold = Instant.now().minus(STALE_LOCK_TIMEOUT);
                List<FriendshipOutboxEvent> batch = outboxEventRepository.findPendingEventsForProcessing(staleThreshold, BATCH_SIZE);
                if (batch.isEmpty()) {
                    return Collections.emptyList();
                }
                for (FriendshipOutboxEvent event : batch) {
                    event.setStatus(OutboxStatus.SENDING.name());
                    event.setProcessedAt(Instant.now());
                }
                return outboxEventRepository.saveAll(batch);
            });

            if (pendingEvents == null || pendingEvents.isEmpty()) {
                return;
            }

            // Giai đoạn 2 (Non-blocking I/O): Gửi Kafka ngoài DB Transaction -> HikariCP không bị chiếm dụng
            for (FriendshipOutboxEvent event : pendingEvents) {
                boolean isKafkaError = processSingleEvent(event);
                if (isKafkaError) {
                    log.warn("Kafka broker gặp sự cố, tạm dừng mẻ xử lý friendship outbox");
                    break;
                }
            }
        } finally {
            isPublishing.set(false);
        }
    }

    private boolean processSingleEvent(FriendshipOutboxEvent event) {
        try {
            if (OutboxEventType.FRIENDSHIP_CHANGED.name().equals(event.getEventType())) {
                FriendshipChangedEvent changedEvent = objectMapper.readValue(
                        event.getPayload(),
                        FriendshipChangedEvent.class
                );
                String partitionKey = event.getAggregateId() != null ? event.getAggregateId() : "";
                kafkaTemplate.send(
                        KafkaTopicConstants.FRIENDSHIP_CHANGED,
                        partitionKey,
                        changedEvent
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

            log.info("Đã gửi Friendship Outbox Event thành công: id={}, type={}", event.getId(), event.getEventType());
            return false;

        } catch (JsonProcessingException e) {
            log.error("Dữ liệu Friendship Outbox Event bị hỏng (Poison Pill): id={}", event.getId(), e);
            handleFailure(event.getId(), e.getMessage(), true);
            return false;

        } catch (Exception e) {
            log.error("Gửi Friendship Outbox Event sang Kafka thất bại: id={}", event.getId(), e);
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
                    log.warn("Friendship Event {} chuyển sang DEAD_LETTER sau {} lần thử", record.getId(), currentRetries);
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
