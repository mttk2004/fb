-- Bổ sung cột username làm handle định danh cá nhân cho user_profiles
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS username VARCHAR(50);

-- Tạo chỉ mục duy nhất cho username
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profiles_username ON user_profiles(username);
