-- Tạo bảng lưu trữ watermark thời điểm xóa cuộc trò chuyện cho từng người dùng (Watermark Pattern)
-- Đảm bảo khi User A xóa cuộc trò chuyện, lịch sử chat của User B hoàn toàn được bảo toàn.
CREATE TABLE IF NOT EXISTS conversation_cleared_watermarks (
    id VARCHAR(255) PRIMARY KEY,
    conversation_id VARCHAR(255) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    cleared_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uq_conversation_watermark_user UNIQUE (conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_watermark_cid_uid ON conversation_cleared_watermarks(conversation_id, user_id);
