-- Thêm cột username vào author_profiles_cache để client điều hướng profile bằng username thay vì displayName/UUID
ALTER TABLE author_profiles_cache ADD COLUMN IF NOT EXISTS username VARCHAR(255);
