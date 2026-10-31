-- Tạo chỉ mục duy nhất không phân biệt hoa thường cho username trong user_profiles
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profiles_lower_username
ON user_profiles (LOWER(username))
WHERE deleted = false;
