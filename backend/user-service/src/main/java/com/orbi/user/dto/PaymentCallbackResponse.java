package com.orbi.user.dto;

public record PaymentCallbackResponse(
        boolean success,
        Long orderCode,
        String message,
        String transactionNo
) {}
