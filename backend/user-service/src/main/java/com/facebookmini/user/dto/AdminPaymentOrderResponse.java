package com.facebookmini.user.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record AdminPaymentOrderResponse(
        String id,
        String userId,
        String username,
        String fullName,
        String avatarUrl,
        Long orderCode,
        BigDecimal amount,
        String packageType,
        String status,
        String paymentMethod,
        String transactionNo,
        String bankCode,
        String description,
        Instant createdAt
) {
}
