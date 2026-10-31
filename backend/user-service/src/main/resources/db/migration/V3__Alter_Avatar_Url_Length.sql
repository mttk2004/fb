-- Tăng độ dài cột avatar_url lên 1000 ký tự để hỗ trợ Presigned URL từ MinIO/S3 chứa query params chữ ký
ALTER TABLE user_profiles ALTER COLUMN avatar_url TYPE VARCHAR(1000);
