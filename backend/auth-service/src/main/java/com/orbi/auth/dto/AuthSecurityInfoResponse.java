package com.orbi.auth.dto;

public record AuthSecurityInfoResponse(
        String authProvider,
        boolean hasPassword,
        String email
) {}
