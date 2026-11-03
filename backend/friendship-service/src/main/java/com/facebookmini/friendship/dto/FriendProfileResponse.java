package com.facebookmini.friendship.dto;

public record FriendProfileResponse(
        String userId,
        String username,
        String displayName,
        String avatarUrl,
        Boolean isVerified
) {
    public FriendProfileResponse(String userId, String displayName, String avatarUrl) {
        this(userId, null, displayName, avatarUrl, false);
    }

    public FriendProfileResponse(String userId, String username, String displayName, String avatarUrl) {
        this(userId, username, displayName, avatarUrl, false);
    }
}
