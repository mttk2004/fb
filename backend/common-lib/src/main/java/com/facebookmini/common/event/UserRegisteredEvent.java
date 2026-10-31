package com.facebookmini.common.event;


public record UserRegisteredEvent(
        String userId,
        String username,
        String email,
        String fullName
) {
    public UserRegisteredEvent(String userId, String username) {
        this(userId, username, null, username);
    }
}
