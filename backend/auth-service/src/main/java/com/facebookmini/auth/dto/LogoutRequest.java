package com.facebookmini.auth.dto;

public record LogoutRequest(
        String refreshToken
) {}
