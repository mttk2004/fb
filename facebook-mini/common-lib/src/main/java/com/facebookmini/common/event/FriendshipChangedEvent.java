package com.facebookmini.common.event;


public record FriendshipChangedEvent(
        String user1Id,
        String user2Id,
        FriendshipAction action
) {}
