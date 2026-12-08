package com.orbi.user.controller;

import com.orbi.common.dto.ApiResponse;
import com.orbi.common.dto.PagedResponse;
import com.orbi.user.dto.AdminPaymentOrderResponse;
import com.orbi.user.dto.AdminStatsResponse;
import com.orbi.user.dto.SendWarningRequest;
import com.orbi.user.dto.UserProfileResponse;
import com.orbi.user.service.AdminService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminController {

    private final AdminService adminService;

    @GetMapping("/stats")
    public ResponseEntity<ApiResponse<AdminStatsResponse>> getStats() {
        return ResponseEntity.ok(ApiResponse.success(adminService.getStats()));
    }

    @GetMapping("/users")
    public ResponseEntity<ApiResponse<PagedResponse<UserProfileResponse>>> getUsers(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        return ResponseEntity.ok(ApiResponse.success(adminService.getUsers(page, size)));
    }

    @PatchMapping("/users/{userId}/status")
    public ResponseEntity<ApiResponse<Void>> updateUserStatus(
            @PathVariable String userId,
            @RequestParam boolean active
    ) {
        adminService.updateUserStatus(userId, active);
        return ResponseEntity.ok(ApiResponse.success(null));
    }

    @GetMapping("/payments")
    public ResponseEntity<ApiResponse<PagedResponse<AdminPaymentOrderResponse>>> getPayments(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        return ResponseEntity.ok(ApiResponse.success(adminService.getPayments(page, size)));
    }

    @PostMapping("/users/{userId}/warn")
    public ResponseEntity<ApiResponse<Void>> warnUser(
            @PathVariable String userId,
            @Valid @RequestBody SendWarningRequest request
    ) {
        adminService.warnUser(userId, request);
        return ResponseEntity.ok(ApiResponse.success(null));
    }
}
