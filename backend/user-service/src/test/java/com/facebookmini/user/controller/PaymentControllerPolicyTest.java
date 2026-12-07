package com.facebookmini.user.controller;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.resolver.CurrentUserIdArgumentResolver;
import com.facebookmini.user.dto.CreatePaymentResponse;
import com.facebookmini.user.dto.PaymentCallbackResponse;
import com.facebookmini.user.service.PaymentService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class PaymentControllerPolicyTest {

    @Mock
    private PaymentService paymentService;

    @Test
    @DisplayName("P1: Mock payment must fail-closed (default false) in both PaymentController @Value and application.yml")
    void mockPayment_mustDefaultToFalse() throws Exception {
        Field field = PaymentController.class.getDeclaredField("mockPaymentEnabled");
        Value valueAnn = field.getAnnotation(Value.class);
        assertThat(valueAnn).isNotNull();
        assertThat(valueAnn.value()).isEqualTo("${application.payment.mock-enabled:false}");

        String yaml = new ClassPathResource("application.yml").getContentAsString(StandardCharsets.UTF_8);
        assertThat(yaml).contains("mock-enabled: ${PAYMENT_MOCK_ENABLED:false}");

        PaymentController fresh = new PaymentController(paymentService);
        assertThatThrownBy(() -> fresh.processMockPayment("u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.MOCK_PAYMENT_DISABLED);
        verifyNoInteractions(paymentService);
    }

    @Test
    @DisplayName("POST /api/v1/payments/vnpay/create delegates to PaymentService with X-User-Id")
    void createVNPayPayment_delegatesToService() throws Exception {
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new PaymentController(paymentService))
                .setCustomArgumentResolvers(new CurrentUserIdArgumentResolver())
                .build();

        when(paymentService.createVNPayPayment(eq("u-1"), any()))
                .thenReturn(new CreatePaymentResponse(1001L, "https://vnpay/pay", BigDecimal.valueOf(50000), "LIFETIME"));

        mockMvc.perform(post("/api/v1/payments/vnpay/create")
                        .header(SecurityConstants.USER_ID_HEADER, "u-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.orderCode").value(1001))
                .andExpect(jsonPath("$.data.paymentUrl").value("https://vnpay/pay"));
    }

    @Test
    @DisplayName("GET /api/v1/payments/vnpay/callback forwards query params to PaymentService")
    void handleVNPayCallback_forwardsParams() throws Exception {
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new PaymentController(paymentService))
                .setCustomArgumentResolvers(new CurrentUserIdArgumentResolver())
                .build();

        when(paymentService.processVNPayCallback(anyMap()))
                .thenReturn(new PaymentCallbackResponse(true, 1001L, "OK", "TXN1"));

        mockMvc.perform(get("/api/v1/payments/vnpay/callback")
                        .param("vnp_TxnRef", "1001")
                        .param("vnp_ResponseCode", "00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.success").value(true));

        verify(paymentService).processVNPayCallback(anyMap());
    }
}
