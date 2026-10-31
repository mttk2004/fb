package com.facebookmini.notification.chat.dto;

import java.time.Instant;

public record ConversationSummaryResponse(
        String conversationId,
        String otherUserId,
        String lastMessage,
        String lastSenderId,
        Instant lastMessageAt,
        long unreadCount
) {}
