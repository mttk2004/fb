-- Migration: Add username to user_profiles_cache
ALTER TABLE user_profiles_cache ADD COLUMN IF NOT EXISTS username VARCHAR(255);
