package com.orbi.notification.chat.dto;

import com.orbi.notification.chat.entity.DirectMessage;

import java.time.Instant;

public record ChatMessageResponse(
        String id,
        String conversationId,
        String senderId,
        String recipientId,
        String content,
        boolean isRead,
        Instant createdAt
) {
    public static ChatMessageResponse fromEntity(DirectMessage message) {
        return new ChatMessageResponse(
                message.getId(),
                message.getConversationId(),
                message.getSenderId(),
                message.getRecipientId(),
                message.getContent(),
                message.isRead(),
                message.getCreatedAt()
        );
    }
}
