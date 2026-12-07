package com.facebookmini.user.service;

import com.facebookmini.common.constant.AggregateTypeConstants;
import com.facebookmini.common.event.UserProfileUpdatedEvent;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.outbox.OutboxTriggerEvent;
import com.facebookmini.common.snowflake.SnowflakeIdGenerator;
import com.facebookmini.user.config.VNPayConfig;
import com.facebookmini.user.dto.CreatePaymentResponse;
import com.facebookmini.user.dto.PaymentCallbackResponse;
import com.facebookmini.user.entity.PaymentOrder;
import com.facebookmini.user.entity.UserOutboxEvent;
import com.facebookmini.user.entity.UserProfile;
import com.facebookmini.user.repository.PaymentOrderRepository;
import com.facebookmini.user.repository.UserOutboxEventRepository;
import com.facebookmini.user.repository.UserProfileRepository;
import com.facebookmini.user.util.VNPayUtils;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {

    @Mock
    private UserProfileRepository userProfileRepository;
    @Mock
    private PaymentOrderRepository paymentOrderRepository;
    @Mock
    private VNPayConfig vnPayConfig;
    @Mock
    private SnowflakeIdGenerator snowflakeIdGenerator;
    @Mock
    private UserOutboxEventRepository outboxEventRepository;
    @Mock
    private OutboxEventPublisherHelper outboxHelper;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    @InjectMocks
    private PaymentService paymentService;

    @Test
    @DisplayName("processMockPayment throws ALREADY_VERIFIED if user is already verified")
    void processMockPayment_alreadyVerified() {
        UserProfile profile = new UserProfile();
        profile.setUserId("user-1");
        profile.setIsVerified(true);

        when(userProfileRepository.findByUserId("user-1")).thenReturn(Optional.of(profile));

        assertThatThrownBy(() -> paymentService.processMockPayment("user-1"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.ALREADY_VERIFIED));
    }

    @Test
    @DisplayName("processMockPayment activates badge and emits UserProfileUpdatedEvent with isVerified=true")
    void processMockPayment_success() {
        UserProfile profile = new UserProfile();
        profile.setUserId("user-1");
        profile.setUsername("kiet");
        profile.setFullName("Kiet Nguyen");
        profile.setAvatarUrl("https://example.com/avatar.png");
        profile.setIsVerified(false);

        when(userProfileRepository.findByUserId("user-1")).thenReturn(Optional.of(profile));
        when(userProfileRepository.save(any(UserProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        UserOutboxEvent outboxEvent = new UserOutboxEvent();
        when(outboxHelper.buildEvent(any(), eq(AggregateTypeConstants.USER), eq("user-1"), eq(OutboxEventType.USER_PROFILE_UPDATED), any()))
                .thenReturn(outboxEvent);

        PaymentCallbackResponse response = paymentService.processMockPayment("user-1");

        assertThat(response.success()).isTrue();
        assertThat(profile.getIsVerified()).isTrue();
        assertThat(profile.getVerifiedAt()).isNotNull();

        verify(paymentOrderRepository).save(any(PaymentOrder.class));
        verify(userProfileRepository).save(profile);
        verify(outboxEventRepository).save(outboxEvent);
        verify(eventPublisher).publishEvent(any(OutboxTriggerEvent.class));

        ArgumentCaptor<Object> payloadCaptor = ArgumentCaptor.forClass(Object.class);
        verify(outboxHelper).buildEvent(any(), eq(AggregateTypeConstants.USER), eq("user-1"), eq(OutboxEventType.USER_PROFILE_UPDATED), payloadCaptor.capture());

        assertThat(payloadCaptor.getValue()).isInstanceOf(UserProfileUpdatedEvent.class);
        UserProfileUpdatedEvent event = (UserProfileUpdatedEvent) payloadCaptor.getValue();
        assertThat(event.userId()).isEqualTo("user-1");
        assertThat(event.username()).isEqualTo("kiet");
        assertThat(event.isVerified()).isTrue();
    }

    @Test
    @DisplayName("createVNPayPayment builds signed VNPay URL and persists PENDING order")
    void createVNPayPayment_successAndGuards() {
        HttpServletRequest req = mock(HttpServletRequest.class);
        when(req.getHeader("X-FORWARDED-FOR")).thenReturn("203.0.113.10");

        // User not found
        when(userProfileRepository.findByUserId("missing")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> paymentService.createVNPayPayment("missing", req))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.USER_NOT_FOUND));

        // Already verified
        UserProfile verified = new UserProfile();
        verified.setUserId("u-ver");
        verified.setIsVerified(true);
        when(userProfileRepository.findByUserId("u-ver")).thenReturn(Optional.of(verified));
        assertThatThrownBy(() -> paymentService.createVNPayPayment("u-ver", req))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.ALREADY_VERIFIED));

        // Happy path
        UserProfile profile = new UserProfile();
        profile.setUserId("u-1");
        profile.setUsername("orbi_user");
        profile.setIsVerified(false);

        when(userProfileRepository.findByUserId("u-1")).thenReturn(Optional.of(profile));
        when(snowflakeIdGenerator.nextId()).thenReturn(10002000L);
        when(vnPayConfig.getVersion()).thenReturn("2.1.0");
        when(vnPayConfig.getCommand()).thenReturn("pay");
        when(vnPayConfig.getTmnCode()).thenReturn("TMN001");
        when(vnPayConfig.getCurrency()).thenReturn("VND");
        when(vnPayConfig.getLocale()).thenReturn("vn");
        when(vnPayConfig.getReturnUrl()).thenReturn("https://orbi.vn/payment/result");
        when(vnPayConfig.getVnpUrl()).thenReturn("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html");
        when(vnPayConfig.getHashSecret()).thenReturn("SUPER_SECRET_KEY");

        CreatePaymentResponse response = paymentService.createVNPayPayment("u-1", req);

        assertThat(response.orderCode()).isEqualTo(10002000L);
        assertThat(response.paymentUrl()).startsWith("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?");
        assertThat(response.paymentUrl()).contains("vnp_TxnRef=10002000");
        assertThat(response.paymentUrl()).contains("vnp_Amount=5000000");
        assertThat(response.paymentUrl()).contains("&vnp_SecureHash=");
        verify(paymentOrderRepository).save(any(PaymentOrder.class));
    }

    @Test
    @DisplayName("processVNPayCallback validates signature, txnRef, order existence, idempotency, success, and failure")
    void processVNPayCallback_allBranches() {
        when(vnPayConfig.getHashSecret()).thenReturn("SECRET_KEY");

        // 1. Missing signature
        assertThat(paymentService.processVNPayCallback(Map.of()).success()).isFalse();

        // 2. Invalid signature
        Map<String, String> badSig = new HashMap<>();
        badSig.put("vnp_TxnRef", "12345");
        badSig.put("vnp_SecureHash", "tampered_hash");
        PaymentCallbackResponse badSigResp = paymentService.processVNPayCallback(badSig);
        assertThat(badSigResp.success()).isFalse();
        assertThat(badSigResp.message()).contains("Chữ ký checksum không hợp lệ");

        // 3. Valid signature but missing TxnRef
        Map<String, String> noTxnFields = new HashMap<>();
        noTxnFields.put("vnp_ResponseCode", "00");
        noTxnFields.put("vnp_SecureHash", VNPayUtils.hashAllFields(noTxnFields, "SECRET_KEY"));
        assertThat(paymentService.processVNPayCallback(noTxnFields).message()).contains("Không tìm thấy mã đơn hàng");

        // 4. Non-numeric TxnRef
        Map<String, String> badTxnFields = new HashMap<>();
        badTxnFields.put("vnp_TxnRef", "abc");
        badTxnFields.put("vnp_SecureHash", VNPayUtils.hashAllFields(badTxnFields, "SECRET_KEY"));
        assertThat(paymentService.processVNPayCallback(badTxnFields).message()).contains("không đúng định dạng");

        // 5. Order not found
        Map<String, String> notFoundFields = new HashMap<>();
        notFoundFields.put("vnp_TxnRef", "404");
        notFoundFields.put("vnp_SecureHash", VNPayUtils.hashAllFields(notFoundFields, "SECRET_KEY"));
        when(paymentOrderRepository.findByOrderCode(404L)).thenReturn(Optional.empty());
        assertThat(paymentService.processVNPayCallback(notFoundFields).message()).contains("Không tìm thấy đơn hàng");

        // 6. Idempotent already SUCCESS order
        PaymentOrder alreadyDone = PaymentOrder.builder()
                .userId("u-1").orderCode(555L).status("SUCCESS").transactionNo("TXN555").build();
        when(paymentOrderRepository.findByOrderCode(555L)).thenReturn(Optional.of(alreadyDone));
        Map<String, String> idemFields = new HashMap<>();
        idemFields.put("vnp_TxnRef", "555");
        idemFields.put("vnp_ResponseCode", "00");
        idemFields.put("vnp_SecureHash", VNPayUtils.hashAllFields(idemFields, "SECRET_KEY"));
        PaymentCallbackResponse idemResp = paymentService.processVNPayCallback(idemFields);
        assertThat(idemResp.success()).isTrue();
        assertThat(idemResp.transactionNo()).isEqualTo("TXN555");

        // 7. ResponseCode = 00 activates verified badge & emits outbox event
        PaymentOrder pendingOrder = PaymentOrder.builder()
                .userId("u-2").orderCode(777L).status("PENDING").build();
        UserProfile profile = new UserProfile();
        profile.setUserId("u-2");
        profile.setUsername("lan");
        profile.setFullName("Lan Anh");
        profile.setIsVerified(false);
        UserOutboxEvent outbox = new UserOutboxEvent();

        when(paymentOrderRepository.findByOrderCode(777L)).thenReturn(Optional.of(pendingOrder));
        when(userProfileRepository.findByUserId("u-2")).thenReturn(Optional.of(profile));
        when(userProfileRepository.save(any(UserProfile.class))).thenAnswer(inv -> inv.getArgument(0));
        when(outboxHelper.buildEvent(any(), eq(AggregateTypeConstants.USER), eq("u-2"), eq(OutboxEventType.USER_PROFILE_UPDATED), any()))
                .thenReturn(outbox);

        Map<String, String> okFields = new HashMap<>();
        okFields.put("vnp_TxnRef", "777");
        okFields.put("vnp_ResponseCode", "00");
        okFields.put("vnp_TransactionNo", "VNP777");
        okFields.put("vnp_BankCode", "NCB");
        okFields.put("vnp_SecureHash", VNPayUtils.hashAllFields(okFields, "SECRET_KEY"));

        PaymentCallbackResponse okResp = paymentService.processVNPayCallback(okFields);
        assertThat(okResp.success()).isTrue();
        assertThat(pendingOrder.getStatus()).isEqualTo("SUCCESS");
        assertThat(profile.getIsVerified()).isTrue();
        verify(outboxEventRepository).save(outbox);

        // 8. ResponseCode != 00 marks order FAILED
        PaymentOrder cancelOrder = PaymentOrder.builder()
                .userId("u-3").orderCode(888L).status("PENDING").build();
        when(paymentOrderRepository.findByOrderCode(888L)).thenReturn(Optional.of(cancelOrder));
        Map<String, String> failFields = new HashMap<>();
        failFields.put("vnp_TxnRef", "888");
        failFields.put("vnp_ResponseCode", "24");
        failFields.put("vnp_TransactionNo", "VNP888");
        failFields.put("vnp_SecureHash", VNPayUtils.hashAllFields(failFields, "SECRET_KEY"));

        PaymentCallbackResponse failResp = paymentService.processVNPayCallback(failFields);
        assertThat(failResp.success()).isFalse();
        assertThat(cancelOrder.getStatus()).isEqualTo("FAILED");
    }
}
