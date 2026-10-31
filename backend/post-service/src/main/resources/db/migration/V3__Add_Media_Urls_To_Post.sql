-- Thêm cột media_urls với kiểu JSONB
ALTER TABLE posts ADD COLUMN media_urls JSONB DEFAULT '[]'::jsonb;
