package com.facebookmini.auth.service;

/**
 * Interface trừu tượng hóa dịch vụ gửi Email (tuân thủ Dependency Inversion Principle).
 * Tách biệt hoàn toàn tầng nghiệp vụ Auth khỏi cơ chế gửi email thực tế (SMTP, SendGrid, AWS SES, Log,...).
 */
public interface EmailService {

    /**
     * Gửi mã OTP khôi phục mật khẩu đến email của người dùng.
     *
     * @param toEmail       địa chỉ email người nhận
     * @param otp           mã OTP gồm 6 chữ số
     * @param expiryMinutes thời hạn hiệu lực của mã OTP tính theo phút
     */
    void sendPasswordResetOtp(String toEmail, String otp, int expiryMinutes);

    /**
     * Gửi mã OTP kích hoạt tài khoản đến email của người dùng.
     *
     * @param toEmail       địa chỉ email người nhận
     * @param otp           mã OTP kích hoạt gồm 6 chữ số
     * @param expiryMinutes thời hạn hiệu lực của mã OTP tính theo phút
     */
    void sendAccountVerificationOtp(String toEmail, String otp, int expiryMinutes);
}
