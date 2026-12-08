package com.orbi.notification.kafka;

import com.orbi.common.constant.KafkaTopicConstants;
import com.orbi.common.event.NotificationEvent;
import com.orbi.notification.dto.NotificationResponse;
import com.orbi.notification.entity.Notification;
import com.orbi.notification.redis.RedisNotificationPublisher;
import com.orbi.notification.service.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class NotificationConsumer {

    private final NotificationService notificationService;
    private final RedisNotificationPublisher redisNotificationPublisher;

    @KafkaListener(topics = KafkaTopicConstants.NOTIFICATION, groupId = "notification-service-group")
    public void consumeNotification(NotificationEvent event) {
        log.info("Nhận được thông báo mới cho User {}: eventId={}, content={}",
                event.recipientId(), event.eventId(), event.content());

        // 1. Lưu vào Database (Idempotent Consumer / Inbox deduplication)
        notificationService.processNotification(event).ifPresent(savedNotification -> {
            // 2. Chỉ phát tán qua Redis Pub/Sub nếu thông báo chưa từng được xử lý trước đó
            NotificationResponse response = NotificationResponse.fromEntity(savedNotification);
            redisNotificationPublisher.publish(response);
        });
    }
}
