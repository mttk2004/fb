package com.facebookmini.notification.service;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.event.NotificationType;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.notification.client.FriendshipClient;
import com.facebookmini.notification.dto.NotificationResponse;
import com.facebookmini.notification.dto.UnreadCountResponse;
import com.facebookmini.notification.entity.Notification;
import com.facebookmini.notification.repository.NotificationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class NotificationServicePolicyTest {

    @Mock
    private NotificationRepository notificationRepository;
    @Mock
    private FriendshipClient friendshipClient;

    private NotificationService service;

    @BeforeEach
    void setUp() {
        service = new NotificationService(notificationRepository, friendshipClient);
    }

    @Test
    @DisplayName("P2: processNotification suppresses self-notifications for social actions")
    void processNotification_suppressesSelfNotification() {
        NotificationEvent selfLike = new NotificationEvent(
                "evt-self", "u-1", "u-1", "Alice", null, NotificationType.LIKE, "p-1", "liked"
        );

        Optional<Notification> res = service.processNotification(selfLike);
        assertThat(res).isEmpty();
        verifyNoInteractions(notificationRepository, friendshipClient);
    }

    @Test
    @DisplayName("P2: processNotification suppresses social notifications from blocked users")
    void processNotification_suppressesBlockedActor() {
        NotificationEvent blockedReply = new NotificationEvent(
                "evt-blk", "u-recipient", "u-blocker", "Bob", null, NotificationType.COMMENT, "p-1", "replied"
        );
        when(friendshipClient.isBlocked("u-recipient", "u-blocker")).thenReturn(true);

        Optional<Notification> res = service.processNotification(blockedReply);
        assertThat(res).isEmpty();
        verify(notificationRepository, never()).save(any());
    }

    @Test
    @DisplayName("processNotification ALWAYS delivers SYSTEM_WARNING even without block check or blank eventId")
    void processNotification_alwaysDeliversSystemWarning() {
        NotificationEvent warning = new NotificationEvent(
                "   ", "u-1", "admin-system", null, null, NotificationType.SYSTEM_WARNING, null, "Cảnh báo vi phạm"
        );
        Notification saved = Notification.builder().id("n-warn").recipientId("u-1").actionType(NotificationType.SYSTEM_WARNING).build();
        when(notificationRepository.save(any(Notification.class))).thenReturn(saved);

        Optional<Notification> res = service.processNotification(warning);
        assertThat(res).isPresent();
        verify(notificationRepository, never()).existsByEventId(anyString());
        verifyNoInteractions(friendshipClient);

        ArgumentCaptor<Notification> captor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(captor.capture());
        assertThat(captor.getValue().getActorName()).isNotBlank();
    }

    @Test
    @DisplayName("IDOR: markAsRead rejects notification owned by another user and skips save when already read")
    void markAsRead_idorAndIdempotency() {
        when(notificationRepository.findByIdAndRecipientId("n-victim", "u-attacker")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.markAsRead("n-victim", "u-attacker"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.NOTIFICATION_NOT_FOUND);

        Notification alreadyRead = Notification.builder().id("n-1").recipientId("u-1").isRead(true).build();
        when(notificationRepository.findByIdAndRecipientId("n-1", "u-1")).thenReturn(Optional.of(alreadyRead));
        service.markAsRead("n-1", "u-1");
        verify(notificationRepository, never()).save(any());

        Notification unread = Notification.builder().id("n-2").recipientId("u-1").isRead(false).build();
        when(notificationRepository.findByIdAndRecipientId("n-2", "u-1")).thenReturn(Optional.of(unread));
        service.markAsRead("n-2", "u-1");
        assertThat(unread.isRead()).isTrue();
        verify(notificationRepository).save(unread);
    }

    @Test
    @DisplayName("IDOR: deleteNotification rejects other user's notification and soft-deletes own notification")
    void deleteNotification_idorAndSoftDelete() {
        when(notificationRepository.findByIdAndRecipientId("n-victim", "u-attacker")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.deleteNotification("n-victim", "u-attacker"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.NOTIFICATION_NOT_FOUND);

        Notification own = Notification.builder().id("n-own").recipientId("u-1").build();
        when(notificationRepository.findByIdAndRecipientId("n-own", "u-1")).thenReturn(Optional.of(own));
        service.deleteNotification("n-own", "u-1");
        assertThat(own.isDeleted()).isTrue();
        assertThat(own.getDeletedBy()).isEqualTo("u-1");
        verify(notificationRepository).save(own);
    }

    @Test
    @DisplayName("getUserNotifications, getUnreadCount, and markAllAsRead scope strictly to recipientId")
    void queryAndBulkMarkAllRead() {
        Notification n = Notification.builder()
                .id("n-10")
                .recipientId("u-1")
                .actorId("u-2")
                .actorName("Bob")
                .actionType(NotificationType.LIKE)
                .targetId("p-1")
                .content("Bob liked")
                .isRead(false)
                .build();
        n.setCreatedAt(Instant.now());

        when(notificationRepository.findByRecipientIdOrderByCreatedAtDesc(eq("u-1"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(n)));
        PagedResponse<NotificationResponse> page = service.getUserNotifications("u-1", 0, 10);
        assertThat(page.content()).hasSize(1);
        assertThat(page.content().getFirst().id()).isEqualTo("n-10");

        when(notificationRepository.countByRecipientIdAndIsReadFalse("u-1")).thenReturn(4L);
        UnreadCountResponse unread = service.getUnreadCount("u-1");
        assertThat(unread.unreadCount()).isEqualTo(4L);

        when(notificationRepository.markAllAsReadByRecipientId(eq("u-1"), any(Instant.class))).thenReturn(4);
        service.markAllAsRead("u-1");
        verify(notificationRepository).markAllAsReadByRecipientId(eq("u-1"), any(Instant.class));
    }
}
