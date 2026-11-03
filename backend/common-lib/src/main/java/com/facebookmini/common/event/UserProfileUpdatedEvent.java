package com.facebookmini.common.event;

public record UserProfileUpdatedEvent(
        String userId,
        String username,
        String displayName,
        String avatarUrl,
        Boolean isVerified
) {
    public UserProfileUpdatedEvent(String userId, String displayName, String avatarUrl) {
        this(userId, null, displayName, avatarUrl, false);
    }

    public UserProfileUpdatedEvent(String userId, String username, String displayName, String avatarUrl) {
        this(userId, username, displayName, avatarUrl, false);
    }
}
