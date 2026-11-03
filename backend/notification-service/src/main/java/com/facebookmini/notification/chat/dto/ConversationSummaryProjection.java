package com.facebookmini.notification.chat.dto;

import java.time.Instant;

public interface ConversationSummaryProjection {
    String getConversationId();
    String getOtherUserId();
    String getLastMessage();
    String getLastSenderId();
    Instant getLastMessageAt();
    Long getUnreadCount();
}
