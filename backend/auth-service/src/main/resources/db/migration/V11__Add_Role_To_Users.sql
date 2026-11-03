-- V11: Thêm cột role cho bảng users và seed tài khoản Admin mặc định
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'ROLE_USER';

-- Seed tài khoản Quản trị viên (admin / Admin@123456)
INSERT INTO users (id, username, email, password_hash, is_active, role, deleted, registration_full_name, auth_provider, created_at, updated_at)
VALUES (
    'admin-system-id',
    'admin',
    'admin@facebookmini.com',
    '$2a$10$lKQo3UVtIGyj33V7H3FBtOrkMb4fr75RTUV2JW6d3x4uzNRj.eWoi', -- Admin@123456
    true,
    'ROLE_ADMIN',
    false,
    'Quản Trị Viên Hệ Thống',
    'LOCAL',
    NOW(),
    NOW()
) ON CONFLICT (id) DO UPDATE SET role = 'ROLE_ADMIN', is_active = true, deleted = false;
