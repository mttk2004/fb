package com.facebookmini.auth.event;

/**
 * Domain Event nội bộ phát ra khi tài khoản người dùng được tạo thành công trong Database.
 * Dùng để kích hoạt gửi mã OTP xác thực email sau khi transaction commit thành công.
 */
public record AccountRegisteredEvent(String email) {
}
