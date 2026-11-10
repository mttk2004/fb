package com.facebookmini.common.event;

public record UserProfileUpdatedEvent(
        String userId,
        String username,
        String displayName,
        String avatarUrl,
        Boolean isVerified,
        Boolean isActive
) {
    public UserProfileUpdatedEvent(String userId, String displayName, String avatarUrl) {
        this(userId, null, displayName, avatarUrl, false, true);
    }

    public UserProfileUpdatedEvent(String userId, String username, String displayName, String avatarUrl) {
        this(userId, username, displayName, avatarUrl, false, true);
    }

    public UserProfileUpdatedEvent(String userId, String username, String displayName, String avatarUrl, Boolean isVerified) {
        this(userId, username, displayName, avatarUrl, isVerified, true);
    }
}
