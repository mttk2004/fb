package com.facebookmini.user.controller;

import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.user.dto.PaymentCallbackResponse;
import com.facebookmini.user.service.PaymentService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentControllerTest {

    @Mock
    private PaymentService paymentService;

    @InjectMocks
    private PaymentController paymentController;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(paymentController, "mockPaymentEnabled", true);
    }

    @Test
    @DisplayName("processMockPayment succeeds when mockPaymentEnabled is true")
    void processMockPayment_success() {
        PaymentCallbackResponse mockResponse = new PaymentCallbackResponse(true, 123456L, "Thành công", "MOCK123");
        when(paymentService.processMockPayment("user-1")).thenReturn(mockResponse);

        ResponseEntity<ApiResponse<PaymentCallbackResponse>> result = paymentController.processMockPayment("user-1");

        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(result.getBody()).isNotNull();
        assertThat(result.getBody().getCode()).isEqualTo(200);
        assertThat(result.getBody().getData().orderCode()).isEqualTo(123456L);
        verify(paymentService).processMockPayment("user-1");
    }

    @Test
    @DisplayName("processMockPayment throws MOCK_PAYMENT_DISABLED when mockPaymentEnabled is false")
    void processMockPayment_disabled() {
        ReflectionTestUtils.setField(paymentController, "mockPaymentEnabled", false);

        assertThatThrownBy(() -> paymentController.processMockPayment("user-1"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(ErrorCode.MOCK_PAYMENT_DISABLED);
                });

        verifyNoInteractions(paymentService);
    }
}
