-- Thêm cột is_verified vào bảng author_profiles_cache để đồng bộ tích xanh của tác giả bài viết / bình luận
ALTER TABLE author_profiles_cache ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE;
