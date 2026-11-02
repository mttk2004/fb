package com.facebookmini.auth.dto;

public record AuthSecurityInfoResponse(
        String authProvider,
        boolean hasPassword,
        String email
) {}
