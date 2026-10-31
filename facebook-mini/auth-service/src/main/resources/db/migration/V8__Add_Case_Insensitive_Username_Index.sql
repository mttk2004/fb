-- Đảm bảo không thể đăng ký 2 username chỉ khác nhau về chữ hoa / chữ thường (Case-Insensitive Unique)
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_lower_username_active
ON users (LOWER(username))
WHERE deleted = false;
