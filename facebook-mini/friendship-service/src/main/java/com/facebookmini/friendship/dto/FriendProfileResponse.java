package com.facebookmini.friendship.dto;

public record FriendProfileResponse(
        String userId,
        String username,
        String displayName,
        String avatarUrl
) {
    public FriendProfileResponse(String userId, String displayName, String avatarUrl) {
        this(userId, null, displayName, avatarUrl);
    }
}
