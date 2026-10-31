package com.facebookmini.auth.service;

import lombok.extern.slf4j.Slf4j;

/**
 * Triển khai mặc định của EmailService dùng logging.
 * Phù hợp cho môi trường local development/testing mà không cần cấu hình SMTP bên ngoài.
 */
@Slf4j
public class LoggingEmailService implements EmailService {

    @Override
    public void sendPasswordResetOtp(String toEmail, String otp, int expiryMinutes) {
        log.info("[EMAIL_SERVICE] Gửi email khôi phục mật khẩu đến: {} | Mã OTP: {} (Hiệu lực: {} phút)",
                toEmail, otp, expiryMinutes);
    }

    @Override
    public void sendAccountVerificationOtp(String toEmail, String otp, int expiryMinutes) {
        log.info("[EMAIL_SERVICE] Gửi email kích hoạt tài khoản đến: {} | Mã OTP: {} (Hiệu lực: {} phút)",
                toEmail, otp, expiryMinutes);
    }
}
