-- Bổ sung cột full_name cho user_profiles để lưu trữ trực tiếp tên đầy đủ
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS full_name VARCHAR(100);

-- Backfill full_name từ first_name và last_name cho các bản ghi đã có
UPDATE user_profiles
SET full_name = CASE
    WHEN TRIM(CONCAT(COALESCE(first_name, ''), ' ', COALESCE(last_name, ''))) <> ''
    THEN TRIM(CONCAT(COALESCE(first_name, ''), ' ', COALESCE(last_name, '')))
    ELSE 'Người dùng'
END
WHERE full_name IS NULL OR full_name = '';

-- Tạo chỉ mục tìm kiếm trên full_name
CREATE INDEX IF NOT EXISTS idx_user_profiles_full_name ON user_profiles(full_name);
