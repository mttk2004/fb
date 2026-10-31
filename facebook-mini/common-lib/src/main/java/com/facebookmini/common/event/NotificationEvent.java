package com.facebookmini.common.event;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;

public record NotificationEvent(
        String eventId,        // ID duy nhất sinh ra từ Outbox Event để đảm bảo Idempotency
        String recipientId,    // Người nhận thông báo (VD: Chủ bài viết)
        String actorId,        // Người thực hiện hành động (VD: Người bấm like)
        String actorName,      // Tên hiển thị của người thực hiện hành động
        String actorAvatarUrl, // Ảnh đại diện của người thực hiện hành động
        NotificationType actionType,
        String targetId,       // ID bài viết hoặc ID bình luận
        String content         // "Nguyễn Văn A vừa thích bài viết của bạn"
) {
    @JsonCreator
    public NotificationEvent(
            @JsonProperty("eventId") String eventId,
            @JsonProperty("recipientId") String recipientId,
            @JsonProperty("actorId") String actorId,
            @JsonProperty("actorName") String actorName,
            @JsonProperty("actorAvatarUrl") String actorAvatarUrl,
            @JsonProperty("actionType") NotificationType actionType,
            @JsonProperty("targetId") String targetId,
            @JsonProperty("content") String content
    ) {
        this.eventId = eventId;
        this.recipientId = recipientId;
        this.actorId = actorId;
        this.actorName = actorName;
        this.actorAvatarUrl = actorAvatarUrl;
        this.actionType = actionType;
        this.targetId = targetId;
        this.content = content;
    }

    public NotificationEvent(
            String recipientId,
            String actorId,
            String actorName,
            String actorAvatarUrl,
            NotificationType actionType,
            String targetId,
            String content
    ) {
        this(null, recipientId, actorId, actorName, actorAvatarUrl, actionType, targetId, content);
    }

    public NotificationEvent(
            String recipientId,
            String actorId,
            NotificationType actionType,
            String targetId,
            String content
    ) {
        this(null, recipientId, actorId, null, null, actionType, targetId, content);
    }

    public NotificationEvent withEventId(String eventId) {
        return new NotificationEvent(eventId, recipientId, actorId, actorName, actorAvatarUrl, actionType, targetId, content);
    }
}
