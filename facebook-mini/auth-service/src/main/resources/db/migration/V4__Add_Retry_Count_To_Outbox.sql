-- Bổ sung số lần thử lại và nhật ký lỗi để xử lý Poison Pill
ALTER TABLE outbox_events ADD COLUMN IF NOT EXISTS retry_count INT NOT NULL DEFAULT 0;
ALTER TABLE outbox_events ADD COLUMN IF NOT EXISTS error_message TEXT;
