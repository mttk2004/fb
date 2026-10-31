package com.facebookmini.notification.kafka;

import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.event.NotificationType;
import com.facebookmini.notification.dto.NotificationResponse;
import com.facebookmini.notification.entity.Notification;
import com.facebookmini.notification.redis.RedisNotificationPublisher;
import com.facebookmini.notification.service.NotificationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class NotificationConsumerTest {

    @Mock
    private NotificationService notificationService;

    @Mock
    private RedisNotificationPublisher redisNotificationPublisher;

    private NotificationConsumer notificationConsumer;

    @BeforeEach
    void setUp() {
        notificationConsumer = new NotificationConsumer(notificationService, redisNotificationPublisher);
    }

    private NotificationEvent createEvent(String eventId) {
        return new NotificationEvent(
                eventId,
                "recipient-1",
                "actor-1",
                "John Doe",
                "http://avatar.url",
                NotificationType.FRIEND_REQUEST,
                "target-1",
                "sent you a friend request"
        );
    }

    @Test
    @DisplayName("consumeNotification should publish to Redis when notification is saved")
    void testConsumeNotificationSuccess() {
        NotificationEvent event = createEvent("evt-1");
        Notification saved = Notification.builder()
                .id("notif-1")
                .eventId("evt-1")
                .recipientId("recipient-1")
                .actorId("actor-1")
                .actionType(NotificationType.FRIEND_REQUEST)
                .content("sent you a friend request")
                .isRead(false)
                .build();
        saved.setCreatedAt(Instant.now());

        when(notificationService.processNotification(event)).thenReturn(Optional.of(saved));

        notificationConsumer.consumeNotification(event);

        verify(redisNotificationPublisher).publish(any(NotificationResponse.class));
    }

    @Test
    @DisplayName("consumeNotification should not publish to Redis when notification is duplicate (Optional.empty)")
    void testConsumeNotificationDuplicateIgnored() {
        NotificationEvent event = createEvent("evt-1");
        when(notificationService.processNotification(event)).thenReturn(Optional.empty());

        notificationConsumer.consumeNotification(event);

        verifyNoInteractions(redisNotificationPublisher);
    }
}
