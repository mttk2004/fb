-- Partial Index tối ưu hóa cho thuật toán News Feed
CREATE INDEX IF NOT EXISTS idx_posts_active_feed
ON posts (created_at DESC, user_id, visibility)
WHERE deleted = false;
