package com.facebookmini.user.controller;

import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.user.client.AuthInternalClient;
import com.facebookmini.user.client.PostInternalClient;
import com.facebookmini.user.dto.AdminStatsResponse;
import com.facebookmini.user.dto.UserProfileResponse;
import com.facebookmini.user.entity.UserProfile;
import com.facebookmini.user.repository.PaymentOrderRepository;
import com.facebookmini.user.repository.UserProfileRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@Slf4j
public class AdminController {

    private final UserProfileRepository userProfileRepository;
    private final PaymentOrderRepository paymentOrderRepository;
    private final PostInternalClient postInternalClient;
    private final AuthInternalClient authInternalClient;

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

        log.info("Admin đã cập nhật trạng thái người dùng {}: active={}", userId, active);
        return ResponseEntity.ok(ApiResponse.success(null));
    }
}
