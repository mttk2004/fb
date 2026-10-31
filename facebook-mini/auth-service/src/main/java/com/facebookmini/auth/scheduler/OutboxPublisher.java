package com.facebookmini.auth.scheduler;


import com.facebookmini.auth.entity.OutboxEvent;
import com.facebookmini.auth.repository.OutboxEventRepository;
import com.facebookmini.common.constant.ScheduleConstants;
import com.facebookmini.common.event.UserRegisteredEvent;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.outbox.OutboxStatus;
import com.facebookmini.common.outbox.OutboxTriggerEvent;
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
public class OutboxPublisher {

    private final OutboxEventRepository outboxEventRepository;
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

    @Scheduled(fixedDelay = ScheduleConstants.FIXED_DELAY_OUTBOX_POLLING_MS) // Quét database mỗi 2 giây
    public void publishPendingEvents() {
        if (!isPublishing.compareAndSet(false, true)) {
            return;
        }
        try {
            // Giai đoạn 1 (Tx ngắn): Khóa batch và cập nhật SENDING, commit ngay để nhả HikariCP connection
            List<OutboxEvent> pendingEvents = transactionTemplate.execute(status -> {
                Instant staleThreshold = Instant.now().minus(STALE_LOCK_TIMEOUT);
                List<OutboxEvent> batch = outboxEventRepository.findPendingEventsForProcessing(staleThreshold, BATCH_SIZE);
                if (batch.isEmpty()) {
                    return Collections.emptyList();
                }
                for (OutboxEvent event : batch) {
                    event.setStatus(OutboxStatus.SENDING.name());
                    event.setProcessedAt(Instant.now());
                }
                return outboxEventRepository.saveAll(batch);
            });

            if (pendingEvents == null || pendingEvents.isEmpty()) {
                return;
            }

            // Giai đoạn 2 (Non-blocking I/O): Gửi Kafka ngoài DB Transaction -> HikariCP không bị chiếm dụng
            for (OutboxEvent event : pendingEvents) {
                boolean isKafkaError = processSingleEvent(event);
                if (isKafkaError) {
                    log.warn("Kafka broker gặp sự cố hoặc timeout, tạm dừng mẻ xử lý để nhường tài nguyên cho lần quét sau");
                    break;
                }
            }
        } finally {
            isPublishing.set(false);
        }
    }

    /**
     * Xử lý một sự kiện.
     * @return true nếu gặp lỗi Kafka/Network (cần ngắt mẻ để tránh treo luồng), false nếu thành công hoặc lỗi dữ liệu (tiếp tục mẻ).
     */
    private boolean processSingleEvent(OutboxEvent event) {
        try {
            if (OutboxEventType.USER_REGISTERED.name().equals(event.getEventType())) {
                UserRegisteredEvent userEvent = objectMapper.readValue(
                        event.getPayload(),
                        UserRegisteredEvent.class
                );

                // Chờ tối đa 5 giây để Kafka Broker phản hồi ACK thành công (không chiếm DB connection)
                kafkaTemplate.send(
                        com.facebookmini.common.constant.KafkaTopicConstants.USER_REGISTERED,
                        event.getAggregateId(),
                        userEvent
                ).get(KAFKA_ACK_TIMEOUT_SECONDS, TimeUnit.SECONDS);
            }

            // Giai đoạn 3 (Tx ngắn độc lập): Đánh dấu thành công trực tiếp bằng 1 câu UPDATE
            transactionTemplate.executeWithoutResult(status ->
                    outboxEventRepository.markAsSent(event.getId(), Instant.now())
            );

            log.info("Đã gửi Outbox Event sang Kafka thành công: id={}, type={}",
                    event.getId(), event.getEventType());
            return false;

        } catch (JsonProcessingException e) {
            log.error("Dữ liệu Outbox Event bị hỏng (Poison Pill): id={}, lỗi={}", event.getId(), e.getMessage());

            handleFailure(event.getId(), e.getMessage(), true);
            return false; // Lỗi do payload bản ghi này, vẫn tiếp tục xử lý các bản ghi khác trong mẻ

        } catch (Exception e) {
            log.error("Gửi Outbox Event sang Kafka thất bại: id={}, lỗi={}", event.getId(), e.getMessage());

            handleFailure(event.getId(), e.getMessage(), false);
            return true; // Lỗi do Kafka Broker / Mạng, báo hiệu ngắt mẻ để tránh timeout hàng loạt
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
                    log.warn("Event {} gặp lỗi (Poison Pill={}) hoặc đã thử lại {} lần -> Chuyển sang DEAD_LETTER",
                            record.getId(), isPoisonPill, currentRetries);
                } else {
                    // Trả lại trạng thái PENDING để lần quét sau thử lại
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
