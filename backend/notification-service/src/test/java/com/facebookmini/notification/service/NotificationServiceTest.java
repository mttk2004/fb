package com.facebookmini.notification.service;

import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.event.NotificationType;
import com.facebookmini.notification.entity.Notification;
import com.facebookmini.notification.repository.NotificationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    @Mock
    private NotificationRepository notificationRepository;

    private NotificationService notificationService;

    @BeforeEach
    void setUp() {
        notificationService = new NotificationService(notificationRepository);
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
    @DisplayName("processNotification should save and return notification when eventId does not exist")
    void testProcessNotificationSuccess() {
        NotificationEvent event = createEvent("evt-123");
        when(notificationRepository.existsByEventId("evt-123")).thenReturn(false);

        Notification savedMock = Notification.builder()
                .id("notif-1")
                .eventId("evt-123")
                .recipientId("recipient-1")
                .build();
        when(notificationRepository.save(any(Notification.class))).thenReturn(savedMock);

        Optional<Notification> result = notificationService.processNotification(event);

        assertTrue(result.isPresent());
        assertEquals("notif-1", result.get().getId());
        ArgumentCaptor<Notification> captor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(captor.capture());
        assertEquals("evt-123", captor.getValue().getEventId());
        assertEquals("recipient-1", captor.getValue().getRecipientId());
    }

    @Test
    @DisplayName("processNotification should return empty when eventId already exists")
    void testProcessNotificationDuplicateExists() {
        NotificationEvent event = createEvent("evt-123");
        when(notificationRepository.existsByEventId("evt-123")).thenReturn(true);

        Optional<Notification> result = notificationService.processNotification(event);

        assertTrue(result.isEmpty());
        verify(notificationRepository, never()).save(any());
    }

    @Test
    @DisplayName("processNotification should catch DataIntegrityViolationException and return empty (Idempotent Safe)")
    void testProcessNotificationDataIntegrityViolationHandled() {
        NotificationEvent event = createEvent("evt-123");
        when(notificationRepository.existsByEventId("evt-123")).thenReturn(false);
        when(notificationRepository.save(any(Notification.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate key violates uq_notifications_event_id"));

        Optional<Notification> result = assertDoesNotThrow(() -> notificationService.processNotification(event));

        assertTrue(result.isEmpty());
        verify(notificationRepository).save(any(Notification.class));
    }

    @Test
    @DisplayName("clearAllNotifications should invoke repository bulk soft-delete")
    void testClearAllNotifications() {
        when(notificationRepository.softDeleteAllByRecipientId(eq("user-1"), any(java.time.Instant.class)))
                .thenReturn(5);

        assertDoesNotThrow(() -> notificationService.clearAllNotifications("user-1"));

        verify(notificationRepository).softDeleteAllByRecipientId(eq("user-1"), any(java.time.Instant.class));
    }
}
