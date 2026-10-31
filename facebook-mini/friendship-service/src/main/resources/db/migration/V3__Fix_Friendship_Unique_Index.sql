-- 1. Xóa bỏ ràng buộc UNIQUE cũ (kiểm tra trên toàn bảng)
ALTER TABLE friendships DROP CONSTRAINT IF EXISTS unique_friendship;

-- 2. Tạo Partial Unique Index: Chỉ bắt buộc duy nhất với những quan hệ chưa bị xóa mềm!
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_friendship
ON friendships (requester_id, receiver_id)
WHERE deleted = false;
