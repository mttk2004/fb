-- 1. Partial indexes for requester and receiver with status on active friendships
CREATE INDEX IF NOT EXISTS idx_friendships_requester_status 
ON friendships(requester_id, status) 
WHERE deleted = false;

CREATE INDEX IF NOT EXISTS idx_friendships_receiver_status 
ON friendships(receiver_id, status) 
WHERE deleted = false;

-- 2. Index for cold-start suggestion sorting on recently registered/updated profiles
CREATE INDEX IF NOT EXISTS idx_user_profiles_cache_updated_at 
ON user_profiles_cache(updated_at DESC);
