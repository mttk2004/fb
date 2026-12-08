package com.orbi.friendship.dto;

public record FriendshipStatusResponse(
        String targetUserId,
        String status
) {}
