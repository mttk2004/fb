package com.facebookmini.friendship.dto;

import com.facebookmini.friendship.entity.Friendship;

import java.time.Instant;

public record FriendshipResponse(
        String id,
        String requesterId,
        String receiverId,
        String status,
        Instant createdAt
) {
    public static FriendshipResponse from(Friendship entity) {
        return new FriendshipResponse(
                entity.getId(),
                entity.getRequesterId(),
                entity.getReceiverId(),
                entity.getStatus().name(),
                entity.getCreatedAt()
        );
    }
}
