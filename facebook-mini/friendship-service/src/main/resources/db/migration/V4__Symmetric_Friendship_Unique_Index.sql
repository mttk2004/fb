-- 1. Xóa index cũ chưa có tính chất đối xứng
DROP INDEX IF EXISTS uq_active_friendship;

-- 2. Tạo Symmetric Partial Unique Index:
-- Dù (userA, userB) hay (userB, userA) thì LEAST và GREATEST đều cho ra cùng một cặp giá trị
CREATE UNIQUE INDEX IF NOT EXISTS uq_symmetric_active_friendship 
ON friendships (
    LEAST(requester_id, receiver_id), 
    GREATEST(requester_id, receiver_id)
) 
WHERE deleted = false;
