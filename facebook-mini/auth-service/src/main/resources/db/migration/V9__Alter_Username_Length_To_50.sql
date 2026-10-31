-- Mở rộng độ dài username từ 20 lên 50 ký tự để đồng bộ với user-service
ALTER TABLE users ALTER COLUMN username TYPE VARCHAR(50);
