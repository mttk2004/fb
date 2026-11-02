package com.facebookmini.user.dto;

public record PaymentCallbackResponse(
        boolean success,
        Long orderCode,
        String message,
        String transactionNo
) {}
