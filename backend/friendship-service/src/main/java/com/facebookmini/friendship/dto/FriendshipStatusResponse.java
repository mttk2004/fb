package com.facebookmini.friendship.dto;

public record FriendshipStatusResponse(
        String targetUserId,
        String status
) {}
