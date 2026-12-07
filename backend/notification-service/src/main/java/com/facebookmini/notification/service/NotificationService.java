package com.facebookmini.notification.service;

import com.facebookmini.common.constant.CommonConstants;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.event.NotificationType;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.util.Pageables;
import com.facebookmini.notification.client.FriendshipClient;
import com.facebookmini.notification.dto.NotificationResponse;
import com.facebookmini.notification.dto.UnreadCountResponse;
import com.facebookmini.notification.entity.Notification;
import com.facebookmini.notification.repository.NotificationRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;

@Service
@Slf4j
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final FriendshipClient friendshipClient;

    public NotificationService(NotificationRepository notificationRepository) {
        this(notificationRepository, null);
    }

    @Autowired
    public NotificationService(NotificationRepository notificationRepository, FriendshipClient friendshipClient) {
        this.notificationRepository = notificationRepository;
        this.friendshipClient = friendshipClient;
    }

    public Optional<Notification> processNotification(NotificationEvent event) {
        boolean isSystemWarning = event.actionType() == NotificationType.SYSTEM_WARNING;
        if (!isSystemWarning) {
            if (event.actorId() != null && event.actorId().equals(event.recipientId())) {
                log.debug("Bỏ qua thông báo tự gửi cho chính mình: userId={}", event.recipientId());
                return Optional.empty();
            }
            if (friendshipClient != null && friendshipClient.isBlocked(event.recipientId(), event.actorId())) {
                log.debug("Bỏ qua thông báo xã hội do có quan hệ chặn giữa recipient={} và actor={}",
                        event.recipientId(), event.actorId());
                return Optional.empty();
            }
        }

        if (event.eventId() != null && !event.eventId().isBlank()) {
            if (notificationRepository.existsByEventId(event.eventId())) {
                log.warn("Thông báo đã được xử lý trước đó, bỏ qua để tránh trùng lặp: eventId={}", event.eventId());
                return Optional.empty();
            }
        }

        try {
            Notification notification = Notification.builder()
                    .eventId(event.eventId())
                    .recipientId(event.recipientId())
                    .actorId(event.actorId())
                    .actorName(CommonConstants.resolveDisplayName(event.actorName()))
                    .actorAvatarUrl(event.actorAvatarUrl())
                    .actionType(event.actionType())
                    .targetId(event.targetId())
                    .content(event.content())
                    .isRead(false)
                    .build();

            Notification saved = notificationRepository.save(notification);
            log.info("Đã lưu thông báo vào database thành công: id={}, recipientId={}, eventId={}",
                    saved.getId(), saved.getRecipientId(), saved.getEventId());
            return Optional.of(saved);
        } catch (DataIntegrityViolationException e) {
            log.warn("Thông báo với eventId={} đã được lưu trước đó bởi luồng khác (Idempotency Safe)", event.eventId());
            return Optional.empty();
        }
    }

    @Transactional(readOnly = true)
    public PagedResponse<NotificationResponse> getUserNotifications(String recipientId, int page, int size) {
        Pageable pageable = Pageables.of(page, size);
        Page<Notification> notificationPage = notificationRepository
                .findByRecipientIdOrderByCreatedAtDesc(recipientId, pageable);

        Page<NotificationResponse> responsePage = notificationPage.map(NotificationResponse::fromEntity);
        return PagedResponse.from(responsePage);
    }

    @Transactional(readOnly = true)
    public UnreadCountResponse getUnreadCount(String recipientId) {
        long count = notificationRepository.countByRecipientIdAndIsReadFalse(recipientId);
        return new UnreadCountResponse(count);
    }

    @Transactional
    public void markAsRead(String notificationId, String recipientId) {
        Notification notification = notificationRepository
                .findByIdAndRecipientId(notificationId, recipientId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOTIFICATION_NOT_FOUND));

        if (!notification.isRead()) {
            notification.setRead(true);
            notificationRepository.save(notification);
            log.info("Đã đánh dấu đã đọc thông báo: id={}, recipientId={}", notificationId, recipientId);
        }
    }

    @Transactional
    public void markAllAsRead(String recipientId) {
        int updatedCount = notificationRepository.markAllAsReadByRecipientId(recipientId, Instant.now());
        log.info("Đã đánh dấu đã đọc toàn bộ {} thông báo của user: {}", updatedCount, recipientId);
    }

    @Transactional
    public void deleteNotification(String notificationId, String recipientId) {
        Notification notification = notificationRepository
                .findByIdAndRecipientId(notificationId, recipientId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOTIFICATION_NOT_FOUND));

        notification.markAsDeleted(recipientId);
        notificationRepository.save(notification);
        log.info("Đã xóa mềm thông báo: id={}, recipientId={}", notificationId, recipientId);
    }

    @Transactional
    public void clearAllNotifications(String recipientId) {
        int deletedCount = notificationRepository.softDeleteAllByRecipientId(recipientId, Instant.now());
        log.info("Đã xóa mềm toàn bộ {} thông báo của user: {}", deletedCount, recipientId);
    }
}
