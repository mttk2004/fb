ALTER TABLE notifications ADD COLUMN IF NOT EXISTS actor_name VARCHAR(255);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS actor_avatar_url TEXT;
