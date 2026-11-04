package com.facebookmini.common.event;

import com.facebookmini.common.constant.NotificationMessageConstants;

public enum NotificationType {
    LIKE,
    LIKE_COMMENT,
    COMMENT,
    FRIEND_REQUEST,
    FRIEND_ACCEPTED,
    SYSTEM_WARNING;

    public String formatMessage(String actorName) {
        return switch (this) {
            case LIKE -> NotificationMessageConstants.formatLike(actorName);
            case LIKE_COMMENT -> NotificationMessageConstants.formatLikeComment(actorName);
            case COMMENT -> NotificationMessageConstants.formatComment(actorName);
            case FRIEND_REQUEST -> NotificationMessageConstants.formatFriendRequest(actorName);
            case FRIEND_ACCEPTED -> NotificationMessageConstants.formatFriendAccepted(actorName);
            case SYSTEM_WARNING -> "Cảnh báo từ Quản trị viên: " + actorName;
        };
    }
}
