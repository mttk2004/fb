-- Luu tru ben vung ho ten nguoi dung trong qua trinh dang ky cho den khi xac thuc email thanh cong
ALTER TABLE users ADD COLUMN IF NOT EXISTS registration_full_name VARCHAR(100);
