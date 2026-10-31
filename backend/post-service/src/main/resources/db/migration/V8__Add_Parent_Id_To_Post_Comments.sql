-- Bổ sung trường parent_id hỗ trợ bình luận trả lời (lồng 1 cấp)
ALTER TABLE post_comments ADD COLUMN IF NOT EXISTS parent_id VARCHAR(255);
CREATE INDEX IF NOT EXISTS idx_post_comments_parent_id ON post_comments(parent_id);
