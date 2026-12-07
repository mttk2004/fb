package com.facebookmini.user.controller;

import com.facebookmini.common.annotation.CurrentUserId;
import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.user.dto.CreatePaymentResponse;
import com.facebookmini.user.dto.PaymentCallbackResponse;
import com.facebookmini.user.service.PaymentService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/payments")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService paymentService;

    @Value("${application.payment.mock-enabled:false}")
    private boolean mockPaymentEnabled;

    @PostMapping("/vnpay/create")
    public ResponseEntity<ApiResponse<CreatePaymentResponse>> createVNPayPayment(
            @CurrentUserId String userId,
            HttpServletRequest request
    ) {
        CreatePaymentResponse response = paymentService.createVNPayPayment(userId, request);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/vnpay/callback")
    public ResponseEntity<ApiResponse<PaymentCallbackResponse>> handleVNPayCallback(
            @RequestParam Map<String, String> queryParams
    ) {
        PaymentCallbackResponse response = paymentService.processVNPayCallback(queryParams);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping("/mock-success")
    public ResponseEntity<ApiResponse<PaymentCallbackResponse>> processMockPayment(
            @CurrentUserId String userId
    ) {
        if (!mockPaymentEnabled) {
            throw new BusinessException(ErrorCode.MOCK_PAYMENT_DISABLED);
        }
        PaymentCallbackResponse response = paymentService.processMockPayment(userId);
        return ResponseEntity.ok(ApiResponse.success(response));
    }
}
