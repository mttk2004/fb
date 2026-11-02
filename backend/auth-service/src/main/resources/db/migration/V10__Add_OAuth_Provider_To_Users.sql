-- Thêm các trường hỗ trợ đăng nhập qua mạng xã hội (Google OAuth2)
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(20) NOT NULL DEFAULT 'LOCAL',
    ADD COLUMN IF NOT EXISTS provider_id VARCHAR(100);

-- Cho phép password_hash null đối với tài khoản đăng nhập qua OAuth2
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

-- Index hỗ trợ tìm kiếm nhanh theo provider và provider_id
CREATE INDEX IF NOT EXISTS idx_users_provider ON users(auth_provider, provider_id);
