package com.facebookmini.user.service;

import com.facebookmini.common.constant.AggregateTypeConstants;
import com.facebookmini.common.constant.CommonConstants;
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
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class PaymentService {

    private static final BigDecimal LIFETIME_PRICE = BigDecimal.valueOf(50000);
    private static final DateTimeFormatter VNP_DATE_FORMATTER =
            DateTimeFormatter.ofPattern("yyyyMMddHHmmss").withZone(ZoneId.of("Asia/Ho_Chi_Minh"));

    private final VNPayConfig vnpayConfig;
    private final PaymentOrderRepository paymentOrderRepository;
    private final UserProfileRepository userProfileRepository;
    private final SnowflakeIdGenerator snowflakeIdGenerator;
    private final UserOutboxEventRepository outboxEventRepository;
    private final OutboxEventPublisherHelper outboxHelper;
    private final ApplicationEventPublisher eventPublisher;

    private void saveOutboxEvent(String aggregateId, OutboxEventType eventType, Object payload) {
        UserOutboxEvent event = outboxHelper.buildEvent(
                new UserOutboxEvent(),
                AggregateTypeConstants.USER,
                aggregateId,
                eventType,
                payload
        );
        outboxEventRepository.save(event);
        eventPublisher.publishEvent(new OutboxTriggerEvent(AggregateTypeConstants.USER, aggregateId));
    }

    @Transactional
    public CreatePaymentResponse createVNPayPayment(String userId, HttpServletRequest request) {
        UserProfile profile = userProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));

        if (Boolean.TRUE.equals(profile.getIsVerified())) {
            throw new BusinessException(ErrorCode.ALREADY_VERIFIED);
        }

        long orderCode = snowflakeIdGenerator.nextId();

        PaymentOrder order = PaymentOrder.builder()
                .userId(userId)
                .orderCode(orderCode)
                .amount(LIFETIME_PRICE)
                .packageType("LIFETIME")
                .status("PENDING")
                .paymentMethod("VNPAY")
                .description("Thanh toan tich xanh Meta Verified cho @" + (profile.getUsername() != null ? profile.getUsername() : userId))
                .build();
        paymentOrderRepository.save(order);

        // Chuẩn bị tham số VNPay
        Instant now = Instant.now();
        String vnpCreateDate = VNP_DATE_FORMATTER.format(now);
        String vnpExpireDate = VNP_DATE_FORMATTER.format(now.plus(Duration.ofMinutes(15)));
        long vnpAmount = LIFETIME_PRICE.longValue() * 100L; // VNPay quy định nhân 100

        Map<String, String> vnpParams = new HashMap<>();
        vnpParams.put("vnp_Version", vnpayConfig.getVersion());
        vnpParams.put("vnp_Command", vnpayConfig.getCommand());
        vnpParams.put("vnp_TmnCode", vnpayConfig.getTmnCode());
        vnpParams.put("vnp_Amount", String.valueOf(vnpAmount));
        vnpParams.put("vnp_CurrCode", vnpayConfig.getCurrency());
        vnpParams.put("vnp_TxnRef", String.valueOf(orderCode));
        vnpParams.put("vnp_OrderInfo", "Thanh toan tich xanh Meta Verified @" + (profile.getUsername() != null ? profile.getUsername() : userId));
        vnpParams.put("vnp_OrderType", "other");
        vnpParams.put("vnp_Locale", vnpayConfig.getLocale());
        vnpParams.put("vnp_ReturnUrl", vnpayConfig.getReturnUrl());
        vnpParams.put("vnp_IpAddr", VNPayUtils.getIpAddress(request));
        vnpParams.put("vnp_CreateDate", vnpCreateDate);
        vnpParams.put("vnp_ExpireDate", vnpExpireDate);

        // Xây dựng chuỗi query và tính chữ ký Checksum HMAC-SHA512
        List<String> fieldNames = new ArrayList<>(vnpParams.keySet());
        Collections.sort(fieldNames);

        StringBuilder hashData = new StringBuilder();
        StringBuilder query = new StringBuilder();

        for (String fieldName : fieldNames) {
            String fieldValue = vnpParams.get(fieldName);
            if (fieldValue != null && !fieldValue.isBlank()) {
                if (!hashData.isEmpty()) {
                    hashData.append('&');
                    query.append('&');
                }
                String encodedKey = URLEncoder.encode(fieldName, StandardCharsets.US_ASCII);
                String encodedValue = URLEncoder.encode(fieldValue, StandardCharsets.US_ASCII);

                hashData.append(fieldName).append('=').append(encodedValue);
                query.append(encodedKey).append('=').append(encodedValue);
            }
        }

        String queryUrl = query.toString();
        String vnpSecureHash = VNPayUtils.hmacSHA512(vnpayConfig.getHashSecret(), hashData.toString());
        String paymentUrl = vnpayConfig.getVnpUrl() + "?" + queryUrl + "&vnp_SecureHash=" + vnpSecureHash;

        log.info("Tạo yêu cầu thanh toán VNPay thành công cho userId: {}, orderCode: {}", userId, orderCode);

        return new CreatePaymentResponse(orderCode, paymentUrl, LIFETIME_PRICE, "LIFETIME");
    }

    @Transactional
    public PaymentCallbackResponse processVNPayCallback(Map<String, String> queryParams) {
        log.info("Tiếp nhận phản hồi callback từ VNPay: {}", queryParams);

        String vnpSecureHash = queryParams.get("vnp_SecureHash");
        if (vnpSecureHash == null || vnpSecureHash.isBlank()) {
            return new PaymentCallbackResponse(false, null, "Không tìm thấy chữ ký bảo mật VNPay", null);
        }

        // Lọc các tham số cần kiểm tra chữ ký (loại bỏ vnp_SecureHash & vnp_SecureHashType)
        Map<String, String> fields = new HashMap<>();
        for (Map.Entry<String, String> entry : queryParams.entrySet()) {
            String key = entry.getKey();
            String val = entry.getValue();
            if (key.startsWith("vnp_") && !key.equals("vnp_SecureHash") && !key.equals("vnp_SecureHashType")) {
                if (val != null && !val.isBlank()) {
                    fields.put(key, val);
                }
            }
        }

        String calculatedHash = VNPayUtils.hashAllFields(fields, vnpayConfig.getHashSecret());
        if (!calculatedHash.equalsIgnoreCase(vnpSecureHash)) {
            log.warn("Chữ ký VNPay không khớp! Tính toán={}, Nhận được={}", calculatedHash, vnpSecureHash);
            return new PaymentCallbackResponse(false, null, "Chữ ký checksum không hợp lệ", null);
        }

        String txnRefStr = queryParams.get("vnp_TxnRef");
        if (txnRefStr == null || txnRefStr.isBlank()) {
            return new PaymentCallbackResponse(false, null, "Không tìm thấy mã đơn hàng", null);
        }

        long orderCode;
        try {
            orderCode = Long.parseLong(txnRefStr);
        } catch (NumberFormatException e) {
            return new PaymentCallbackResponse(false, null, "Mã đơn hàng không đúng định dạng", null);
        }

        PaymentOrder order = paymentOrderRepository.findByOrderCode(orderCode)
                .orElse(null);
        if (order == null) {
            log.warn("Không tìm thấy đơn hàng với orderCode: {}", orderCode);
            return new PaymentCallbackResponse(false, orderCode, "Không tìm thấy đơn hàng trong hệ thống", null);
        }

        // Nếu đơn hàng đã thành công từ trước (tránh xử lý lặp lại do IPN & Return URL gọi đồng thời)
        if ("SUCCESS".equalsIgnoreCase(order.getStatus())) {
            return new PaymentCallbackResponse(true, orderCode, "Đơn hàng đã được thanh toán thành công", order.getTransactionNo());
        }

        String responseCode = queryParams.get("vnp_ResponseCode");
        String transactionNo = queryParams.get("vnp_TransactionNo");
        String bankCode = queryParams.get("vnp_BankCode");

        if ("00".equals(responseCode)) {
            order.setStatus("SUCCESS");
            order.setPaidAt(Instant.now());
            order.setTransactionNo(transactionNo);
            order.setBankCode(bankCode);
            paymentOrderRepository.save(order);

            // Kích hoạt tích xanh vĩnh viễn cho User
            userProfileRepository.findByUserId(order.getUserId()).ifPresent(profile -> {
                profile.setIsVerified(true);
                profile.setVerifiedAt(Instant.now());
                UserProfile savedProfile = userProfileRepository.save(profile);

                // Đồng bộ sang post-service, search-service, friendship-service qua Outbox Event
                String displayName = CommonConstants.resolveDisplayName(savedProfile.getFullName());
                var event = new UserProfileUpdatedEvent(
                        savedProfile.getUserId(),
                        savedProfile.getUsername(),
                        displayName,
                        savedProfile.getAvatarUrl(),
                        Boolean.TRUE.equals(savedProfile.getIsVerified())
                );
                saveOutboxEvent(savedProfile.getUserId(), OutboxEventType.USER_PROFILE_UPDATED, event);

                log.info("Đã kích hoạt huy hiệu Tích Xanh trọn đời thành công và bắn Outbox Event cho userId: {}", order.getUserId());
            });

            return new PaymentCallbackResponse(true, orderCode, "Thanh toán thành công! Huy hiệu tích xanh đã được kích hoạt.", transactionNo);
        } else {
            order.setStatus("FAILED");
            paymentOrderRepository.save(order);
            log.info("Thanh toán thất bại hoặc người dùng hủy đơn orderCode: {}, responseCode: {}", orderCode, responseCode);
            return new PaymentCallbackResponse(false, orderCode, "Giao dịch không thành công (Mã lỗi: " + responseCode + ")", transactionNo);
        }
    }

    @Transactional
    public PaymentCallbackResponse processMockPayment(String userId) {
        UserProfile profile = userProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));

        if (Boolean.TRUE.equals(profile.getIsVerified())) {
            throw new BusinessException(ErrorCode.ALREADY_VERIFIED);
        }

        long orderCode = snowflakeIdGenerator.nextId();
        String mockTxn = "MOCK-" + orderCode;

        PaymentOrder order = PaymentOrder.builder()
                .userId(userId)
                .orderCode(orderCode)
                .amount(LIFETIME_PRICE)
                .packageType("LIFETIME")
                .status("SUCCESS")
                .paymentMethod("MOCK")
                .transactionNo(mockTxn)
                .bankCode("MOCK_BANK")
                .description("Kích hoạt tích xanh thử nghiệm nhanh (Mock Sandbox)")
                .paidAt(Instant.now())
                .build();
        paymentOrderRepository.save(order);

        profile.setIsVerified(true);
        profile.setVerifiedAt(Instant.now());
        UserProfile savedProfile = userProfileRepository.save(profile);

        // Đồng bộ sang post-service, search-service, friendship-service qua Outbox Event
        String displayName = CommonConstants.resolveDisplayName(savedProfile.getFullName());
        var event = new UserProfileUpdatedEvent(
                savedProfile.getUserId(),
                savedProfile.getUsername(),
                displayName,
                savedProfile.getAvatarUrl(),
                Boolean.TRUE.equals(savedProfile.getIsVerified())
        );
        saveOutboxEvent(savedProfile.getUserId(), OutboxEventType.USER_PROFILE_UPDATED, event);

        log.info("Kích hoạt tích xanh thử nghiệm nhanh (Mock) thành công và bắn Outbox Event cho userId: {}", userId);

        return new PaymentCallbackResponse(true, orderCode, "Kích hoạt tích xanh thử nghiệm thành công!", mockTxn);
    }
}
