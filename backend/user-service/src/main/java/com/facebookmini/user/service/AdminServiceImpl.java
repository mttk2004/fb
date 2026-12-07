package com.facebookmini.user.service;

import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.event.NotificationType;
import com.facebookmini.common.event.UserProfileUpdatedEvent;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.util.Pageables;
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
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class AdminServiceImpl implements AdminService {

    private final UserProfileRepository userProfileRepository;
    private final PaymentOrderRepository paymentOrderRepository;
    private final PostInternalClient postInternalClient;
    private final AuthInternalClient authInternalClient;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final StringRedisTemplate stringRedisTemplate;

    @Override
    @Transactional(readOnly = true)
    public AdminStatsResponse getStats() {
        long totalUsers = userProfileRepository.count();
        long totalPosts = postInternalClient.getPostCount();
        long totalVipOrders = paymentOrderRepository.countByStatus("SUCCESS");
        long totalRevenue = paymentOrderRepository.calculateTotalCompletedRevenue();

        return new AdminStatsResponse(totalUsers, totalPosts, totalVipOrders, totalRevenue);
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResponse<UserProfileResponse> getUsers(int page, int size) {
        PageRequest pageRequest = Pageables.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<UserProfile> profiles = userProfileRepository.findAll(pageRequest);
        return PagedResponse.from(profiles.map(UserProfileResponse::from));
    }

    @Override
    @Transactional
    public void updateUserStatus(String userId, boolean active) {
        UserProfile profile = userProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));

        if (!active && "ROLE_ADMIN".equals(profile.getRole())) {
            log.warn("Từ chối khóa tài khoản quản trị viên: userId={}", userId);
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }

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

        // Bắn sự kiện cập nhật profile để đồng bộ trạng thái active/locked sang search-service
        var profileEvent = new UserProfileUpdatedEvent(
                userId,
                profile.getUsername(),
                profile.getFullName(),
                profile.getAvatarUrl(),
                profile.getIsVerified(),
                active
        );
        kafkaTemplate.send(KafkaTopicConstants.USER_PROFILE_UPDATED, userId, profileEvent);

        log.info("Admin đã cập nhật trạng thái người dùng {}: active={}", userId, active);
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResponse<AdminPaymentOrderResponse> getPayments(int page, int size) {
        PageRequest pageRequest = Pageables.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<PaymentOrder> orders = paymentOrderRepository.findAll(pageRequest);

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

        return new PagedResponse<>(
                responses,
                orders.getNumber(),
                orders.getSize(),
                orders.getTotalElements(),
                orders.getTotalPages(),
                orders.isLast()
        );
    }

    @Override
    public void warnUser(String userId, SendWarningRequest request) {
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
    }
}
