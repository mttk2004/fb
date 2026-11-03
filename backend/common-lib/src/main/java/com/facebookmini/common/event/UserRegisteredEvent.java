package com.facebookmini.common.event;


public record UserRegisteredEvent(
        String userId,
        String username,
        String email,
        String fullName,
        String role
) {
    public UserRegisteredEvent(String userId, String username, String email, String fullName) {
        this(userId, username, email, fullName, "ROLE_USER");
    }

    public UserRegisteredEvent(String userId, String username) {
        this(userId, username, null, username, "ROLE_USER");
    }
}
