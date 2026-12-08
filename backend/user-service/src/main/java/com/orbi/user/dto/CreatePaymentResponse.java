package com.orbi.user.dto;

import java.math.BigDecimal;

public record CreatePaymentResponse(
        Long orderCode,
        String paymentUrl,
        BigDecimal amount,
        String packageType
) {}
