-- Bổ sung các trường cover_url, dob, gender cho user_profiles
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS cover_url VARCHAR(1000);
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS dob DATE;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS gender VARCHAR(20);
