-- Migration tối ưu hóa Keyset Cursor Pagination cho Newsfeed
CREATE INDEX IF NOT EXISTS idx_posts_feed_keyset
ON posts (created_at DESC, id DESC, user_id, visibility)
WHERE deleted = false;
