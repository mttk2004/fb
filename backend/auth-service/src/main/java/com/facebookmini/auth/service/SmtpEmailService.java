package com.facebookmini.auth.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

@RequiredArgsConstructor
@Slf4j
public class SmtpEmailService implements EmailService {

    private final JavaMailSender mailSender;
    private final String fromEmail;

    @Override
    public void sendPasswordResetOtp(String toEmail, String otp, int expiryMinutes) {
        if (isLocalTestEmail(toEmail)) {
            log.info("[SMTP-SKIP] Bỏ qua gửi mail thật cho địa chỉ test/local {}: OTP khôi phục = {}", toEmail, otp);
            return;
        }
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(toEmail);
            message.setSubject("[Facebook Mini] Khôi phục mật khẩu tài khoản");
            message.setText("Xin chào,\n\nMã OTP khôi phục mật khẩu của bạn là: " + otp
                    + "\nMã này có hiệu lực trong " + expiryMinutes + " phút.\n"
                    + "Nếu bạn không yêu cầu hành động này, vui lòng bỏ qua email.\n\n"
                    + "Trân trọng,\nĐội ngũ Facebook Mini");

            mailSender.send(message);
            log.info("[SMTP] Đã gửi email khôi phục mật khẩu thành công đến: {}", toEmail);
        } catch (Exception e) {
            log.error("[SMTP] Lỗi khi gửi email khôi phục mật khẩu đến {}: {}", toEmail, e.getMessage(), e);
        }
    }

    @Override
    public void sendAccountVerificationOtp(String toEmail, String otp, int expiryMinutes) {
        if (isLocalTestEmail(toEmail)) {
            log.info("[SMTP-SKIP] Bỏ qua gửi mail thật cho địa chỉ test/local {}: OTP kích hoạt = {}", toEmail, otp);
            return;
        }
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(toEmail);
            message.setSubject("[Facebook Mini] Kích hoạt tài khoản của bạn");
            message.setText("Xin chào,\n\nCảm ơn bạn đã đăng ký tài khoản Facebook Mini!\n"
                    + "Mã OTP kích hoạt tài khoản của bạn là: " + otp
                    + "\nMã này có hiệu lực trong " + expiryMinutes + " phút.\n\n"
                    + "Trân trọng,\nĐội ngũ Facebook Mini");

            mailSender.send(message);
            log.info("[SMTP] Đã gửi email kích hoạt tài khoản thành công đến: {}", toEmail);
        } catch (Exception e) {
            log.error("[SMTP] Lỗi khi gửi email kích hoạt tài khoản đến {}: {}", toEmail, e.getMessage(), e);
        }
    }

    private boolean isLocalTestEmail(String email) {
        return email != null && email.trim().toLowerCase().endsWith(".local");
    }
}
