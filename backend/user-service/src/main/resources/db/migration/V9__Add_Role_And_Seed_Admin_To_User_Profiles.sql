-- V9: Thêm cột role và is_active cho bảng user_profiles và seed tài khoản Admin
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'ROLE_USER';
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- Seed hồ sơ quản trị viên
INSERT INTO user_profiles (id, user_id, username, full_name, role, is_active, is_verified, deleted, created_at, updated_at)
VALUES (
    'admin-profile-id',
    'admin-system-id',
    'admin',
    'Quản Trị Viên Hệ Thống',
    'ROLE_ADMIN',
    true,
    true,
    false,
    NOW(),
    NOW()
) ON CONFLICT (id) DO UPDATE SET role = 'ROLE_ADMIN', is_active = true, deleted = false;
