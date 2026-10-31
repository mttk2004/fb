package com.facebookmini.common.constant;

public final class NotificationMessageConstants {

    private NotificationMessageConstants() {}

    // Suffixes for notification actions
    public static final String SUFFIX_LIKE = "vừa thích bài viết của bạn";
    public static final String SUFFIX_LIKE_COMMENT = "vừa thích bình luận của bạn";
    public static final String SUFFIX_COMMENT = "vừa bình luận bài viết của bạn";
    public static final String SUFFIX_REPLY_COMMENT = "vừa trả lời bình luận của bạn";
    public static final String SUFFIX_FRIEND_REQUEST = "đã gửi cho bạn một lời mời kết bạn";
    public static final String SUFFIX_FRIEND_ACCEPTED = "đã chấp nhận lời mời kết bạn của bạn";

    // Formatted full message helpers
    public static String formatLike(String actorName) {
        return actorName + " " + SUFFIX_LIKE;
    }

    public static String formatLikeComment(String actorName) {
        return actorName + " " + SUFFIX_LIKE_COMMENT;
    }

    public static String formatComment(String actorName) {
        return actorName + " " + SUFFIX_COMMENT;
    }

    public static String formatReplyComment(String actorName) {
        return actorName + " " + SUFFIX_REPLY_COMMENT;
    }

    public static String formatFriendRequest(String actorName) {
        return actorName + " " + SUFFIX_FRIEND_REQUEST;
    }

    public static String formatFriendAccepted(String actorName) {
        return actorName + " " + SUFFIX_FRIEND_ACCEPTED;
    }
}
