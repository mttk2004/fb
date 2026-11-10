package com.facebookmini.common.constant;

public final class FriendshipRelationConstants {

    private FriendshipRelationConstants() {
    }

    public static final String SELF = "SELF";
    public static final String FRIENDS = "FRIENDS";
    public static final String BLOCKED_BY_ME = "BLOCKED_BY_ME";
    public static final String BLOCKED_BY_TARGET = "BLOCKED_BY_TARGET";
    public static final String BLOCKED_MUTUAL = "BLOCKED_MUTUAL";
    public static final String PENDING_SENT = "PENDING_SENT";
    public static final String PENDING_RECEIVED = "PENDING_RECEIVED";
    public static final String NONE = "NONE";

    /**
     * Kiểm tra trạng thái quan hệ có phải là quan hệ Chặn (Block) hay không.
     */
    public static boolean isBlocked(String status) {
        if (status == null || status.isBlank()) {
            return false;
        }
        return BLOCKED_BY_ME.equals(status)
                || BLOCKED_BY_TARGET.equals(status)
                || BLOCKED_MUTUAL.equals(status);
    }
}
