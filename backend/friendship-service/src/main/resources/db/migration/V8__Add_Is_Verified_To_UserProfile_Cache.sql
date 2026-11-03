-- Thêm cột is_verified vào user_profiles_cache để hiển thị tích xanh trong danh sách bạn bè, lời mời kết bạn, gợi ý kết bạn
ALTER TABLE user_profiles_cache ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE;
