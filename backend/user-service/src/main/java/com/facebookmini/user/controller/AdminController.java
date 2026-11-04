package com.facebookmini.user.controller;

import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.event.NotificationType;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.user.client.AuthInternalClient;
import com.facebookmini.user.client.PostInternalClient;
import com.facebookmini.user.dto.AdminPaymentOrderResponse;
import com.facebookmini.user.dto.AdminStatsResponse;
import com.facebookmini.user.dto.SendWarningRequest;
import com.facebookmini.user.dto.UserProfileResponse;
import com.facebookmini.user.entity.PaymentOrder;
import com.facebookmini.user.entity.UserProfile;
import com.facebookmini.user.repository.PaymentOrderRepository;
import com.facebookmini.user.repository.UserProfileRepository;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@Slf4j
public class AdminController {

    private final UserProfileRepository userProfileRepository;
    private final PaymentOrderRepository paymentOrderRepository;
    private final PostInternalClient postInternalClient;
    private final AuthInternalClient authInternalClient;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final StringRedisTemplate stringRedisTemplate;

    @org.springframework.context.event.EventListener(org.springframework.boot.context.event.ApplicationReadyEvent.class)
    public void syncLockedUsersToRedisOnStartup() {
        try {
            List<UserProfile> lockedProfiles = userProfileRepository.findByIsActiveFalse();
            for (UserProfile p : lockedProfiles) {
                stringRedisTemplate.opsForValue().set(RedisCacheConstants.LOCKED_USER_PREFIX + p.getUserId(), "true");
            }
            if (!lockedProfiles.isEmpty()) {
                log.info("Đã đồng bộ {} tài khoản bị khóa từ DB vào Redis", lockedProfiles.size());
            }
        } catch (Exception e) {
            log.error("Không thể đồng bộ danh sách tài khoản bị khóa vào Redis: {}", e.getMessage());
        }
    }

    @GetMapping("/stats")
    public ResponseEntity<ApiResponse<AdminStatsResponse>> getStats() {
        long totalUsers = userProfileRepository.count();
        long totalPosts = postInternalClient.getPostCount();
        long totalVipOrders = paymentOrderRepository.countByStatus("SUCCESS");
        long totalRevenue = paymentOrderRepository.calculateTotalCompletedRevenue();

        AdminStatsResponse stats = new AdminStatsResponse(totalUsers, totalPosts, totalVipOrders, totalRevenue);
        return ResponseEntity.ok(ApiResponse.success(stats));
    }

    @GetMapping("/users")
    public ResponseEntity<ApiResponse<PagedResponse<UserProfileResponse>>> getUsers(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        Page<UserProfile> profiles = userProfileRepository.findAll(
                PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"))
        );
        return ResponseEntity.ok(ApiResponse.success(PagedResponse.from(profiles.map(UserProfileResponse::from))));
    }

    @PatchMapping("/users/{userId}/status")
    @Transactional
    public ResponseEntity<ApiResponse<Void>> updateUserStatus(
            @PathVariable String userId,
            @RequestParam boolean active
    ) {
        UserProfile profile = userProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));

        profile.setIsActive(active);
        userProfileRepository.save(profile);

        // Đồng bộ trạng thái khóa/mở khóa sang auth-service
        authInternalClient.updateUserStatus(userId, active);

        // Cập nhật trạng thái khóa tức thì vào Redis để API Gateway chặn truy cập
        if (!active) {
            stringRedisTemplate.opsForValue().set(RedisCacheConstants.LOCKED_USER_PREFIX + userId, "true");
        } else {
            stringRedisTemplate.delete(RedisCacheConstants.LOCKED_USER_PREFIX + userId);
        }

        log.info("Admin đã cập nhật trạng thái người dùng {}: active={}", userId, active);
        return ResponseEntity.ok(ApiResponse.success(null));
    }

    @GetMapping("/payments")
    public ResponseEntity<ApiResponse<PagedResponse<AdminPaymentOrderResponse>>> getPayments(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        Page<PaymentOrder> orders = paymentOrderRepository.findAll(
                PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"))
        );

        Set<String> userIds = orders.getContent().stream()
                .map(PaymentOrder::getUserId)
                .collect(Collectors.toSet());

        Map<String, UserProfile> userProfileMap = userProfileRepository.findByUserIdIn(userIds).stream()
                .collect(Collectors.toMap(UserProfile::getUserId, p -> p, (a, b) -> a));

        List<AdminPaymentOrderResponse> responses = orders.getContent().stream()
                .map(order -> {
                    UserProfile profile = userProfileMap.get(order.getUserId());
                    String username = profile != null ? profile.getUsername() : "unknown";
                    String fullName = profile != null ? profile.getFullName() : "Người dùng";
                    String avatarUrl = profile != null ? profile.getAvatarUrl() : null;
                    return new AdminPaymentOrderResponse(
                            order.getId(),
                            order.getUserId(),
                            username,
                            fullName,
                            avatarUrl,
                            order.getOrderCode(),
                            order.getAmount(),
                            order.getPackageType(),
                            order.getStatus(),
                            order.getPaymentMethod(),
                            order.getTransactionNo(),
                            order.getBankCode(),
                            order.getDescription(),
                            order.getCreatedAt()
                    );
                })
                .toList();

        PagedResponse<AdminPaymentOrderResponse> pagedResponse = new PagedResponse<>(
                responses,
                orders.getNumber(),
                orders.getSize(),
                orders.getTotalElements(),
                orders.getTotalPages(),
                orders.isLast()
        );
        return ResponseEntity.ok(ApiResponse.success(pagedResponse));
    }

    @PostMapping("/users/{userId}/warn")
    public ResponseEntity<ApiResponse<Void>> warnUser(
            @PathVariable String userId,
            @Valid @RequestBody SendWarningRequest request
    ) {
        UserProfile profile = userProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));

        var event = new NotificationEvent(
                UUID.randomUUID().toString(),
                userId,
                "admin-system",
                "Quản Trị Viên Hệ Thống",
                null,
                NotificationType.SYSTEM_WARNING,
                null,
                "Cảnh báo vi phạm: " + request.reason().trim()
        );

        kafkaTemplate.send(KafkaTopicConstants.NOTIFICATION, userId, event);
        log.info("Admin đã gửi cảnh báo tới userId {} (@{}): {}", userId, profile.getUsername(), request.reason());
        return ResponseEntity.ok(ApiResponse.success(null));
    }
}
