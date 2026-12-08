package com.orbi.auth.controller;

import com.orbi.auth.dto.AuthResponse;
import com.orbi.auth.dto.AuthSecurityInfoResponse;
import com.orbi.auth.dto.ChangePasswordRequest;
import com.orbi.auth.dto.ForgotPasswordRequest;
import com.orbi.auth.dto.GoogleLoginRequest;
import com.orbi.auth.dto.LoginRequest;
import com.orbi.auth.dto.LogoutRequest;
import com.orbi.auth.dto.RefreshTokenRequest;
import com.orbi.auth.dto.RegisterRequest;
import com.orbi.auth.dto.ResendVerificationRequest;
import com.orbi.auth.dto.ResetPasswordRequest;
import com.orbi.auth.dto.VerifyEmailRequest;
import com.orbi.auth.service.AuthService;
import com.orbi.common.annotation.CurrentUserId;
import com.orbi.common.dto.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<String>> register(@Valid @RequestBody RegisterRequest request) {
        authService.register(request);
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(ApiResponse.created("Đăng ký tài khoản thành công. Vui lòng kiểm tra email để nhận mã OTP kích hoạt", null));
    }

    @PostMapping("/verify-email")
    public ResponseEntity<ApiResponse<String>> verifyEmail(@Valid @RequestBody VerifyEmailRequest request) {
        authService.verifyEmail(request);
        return ResponseEntity.ok(ApiResponse.success("Kích hoạt tài khoản thành công. Bạn có thể đăng nhập ngay bây giờ"));
    }

    @PostMapping("/resend-verification")
    public ResponseEntity<ApiResponse<String>> resendVerification(@Valid @RequestBody ResendVerificationRequest request) {
        authService.resendVerification(request);
        return ResponseEntity.ok(ApiResponse.success("Mã OTP kích hoạt tài khoản đã được gửi đến email của bạn nếu tài khoản tồn tại trong hệ thống"));
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest request) {
        AuthResponse response = authService.login(request);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping("/google")
    public ResponseEntity<ApiResponse<AuthResponse>> googleLogin(@Valid @RequestBody GoogleLoginRequest request) {
        AuthResponse response = authService.loginWithGoogle(request);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<AuthResponse>> refresh(@Valid @RequestBody RefreshTokenRequest request) {
        AuthResponse response = authService.refreshToken(request);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/password/info")
    public ResponseEntity<ApiResponse<AuthSecurityInfoResponse>> getPasswordInfo(
            @CurrentUserId String userId
    ) {
        AuthSecurityInfoResponse response = authService.getSecurityInfo(userId);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PutMapping("/password")
    public ResponseEntity<ApiResponse<Void>> updatePassword(
            @CurrentUserId String userId,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authHeader,
            @Valid @RequestBody ChangePasswordRequest request
    ) {
        authService.changePassword(userId, authHeader, request);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<ApiResponse<String>> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        authService.forgotPassword(request);
        return ResponseEntity.ok(ApiResponse.success("Mã OTP khôi phục mật khẩu đã được gửi đến email của bạn nếu tài khoản tồn tại trong hệ thống"));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<ApiResponse<String>> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request);
        return ResponseEntity.ok(ApiResponse.success("Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới"));
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<String>> logout(
            @CurrentUserId(required = false) String userId,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authHeader,
            @RequestBody(required = false) LogoutRequest request
    ) {
        authService.logout(userId, authHeader, request);
        return ResponseEntity.ok(ApiResponse.success("Đăng xuất thành công"));
    }

    @PutMapping("/internal/users/{userId}/status")
    public ResponseEntity<ApiResponse<Void>> updateUserStatus(
            @PathVariable String userId,
            @RequestParam boolean active
    ) {
        authService.updateUserStatusInternal(userId, active);
        return ResponseEntity.ok(ApiResponse.success());
    }
}
