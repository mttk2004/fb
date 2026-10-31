package com.facebookmini.notification.dto;

import com.facebookmini.notification.entity.Notification;
import lombok.Builder;

import java.time.Instant;

@Builder
public record NotificationResponse(
        String id,
        String recipientId,
        String actorId,
        String actorName,
        String actorAvatarUrl,
        String actionType,
        String targetId,
        String content,
        boolean isRead,
        Instant createdAt
) {
    public static NotificationResponse fromEntity(Notification entity) {
        return NotificationResponse.builder()
                .id(entity.getId())
                .recipientId(entity.getRecipientId())
                .actorId(entity.getActorId())
                .actorName(entity.getActorName())
                .actorAvatarUrl(entity.getActorAvatarUrl())
                .actionType(entity.getActionType() != null ? entity.getActionType().name() : null)
                .targetId(entity.getTargetId())
                .content(entity.getContent())
                .isRead(entity.isRead())
                .createdAt(entity.getCreatedAt())
                .build();
    }
}
