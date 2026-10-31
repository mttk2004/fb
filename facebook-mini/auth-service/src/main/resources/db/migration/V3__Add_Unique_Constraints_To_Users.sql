-- Bổ sung ràng buộc duy nhất cho username và email (ở cấp độ Database)
-- Áp dụng Partial Index để tương thích hoàn hảo nếu sau này người dùng kích hoạt xóa tài khoản mềm

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_username_active
ON users (username)
WHERE deleted = false;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_active
ON users (email)
WHERE deleted = false;
