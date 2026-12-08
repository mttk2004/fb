package com.orbi.auth.dto;

public record LogoutRequest(
        String refreshToken
) {}
