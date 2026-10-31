-- 1. Thao khoa ngoai refresh_tokens -> users
ALTER TABLE refresh_tokens DROP CONSTRAINT IF EXISTS refresh_tokens_user_id_fkey;

-- 2. Chuyen users.id sang VARCHAR(36)
ALTER TABLE users ALTER COLUMN id DROP IDENTITY IF EXISTS;
ALTER TABLE users ALTER COLUMN id TYPE VARCHAR(36) USING id::text;

-- 3. Chuyen refresh_tokens.user_id sang VARCHAR(36)
ALTER TABLE refresh_tokens ALTER COLUMN user_id TYPE VARCHAR(36) USING user_id::text;

-- 4. Tai lap khoa ngoai
ALTER TABLE refresh_tokens ADD CONSTRAINT refresh_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- 5. Don dep Bounded Context: Loai bo cac cot thuoc ve UserProfile
ALTER TABLE users DROP COLUMN IF EXISTS avatar_url;
ALTER TABLE users DROP COLUMN IF EXISTS bio;
ALTER TABLE users DROP COLUMN IF EXISTS full_name;
