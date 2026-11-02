-- V8__Add_Verified_Badge_And_Payment_Orders.sql

-- 1. Thêm cột tích xanh và thời điểm kích hoạt vào bảng user_profiles
ALTER TABLE user_profiles 
ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS verified_at TIMESTAMP WITH TIME ZONE NULL;

CREATE INDEX IF NOT EXISTS idx_user_profiles_verified ON user_profiles(is_verified);

-- 2. Tạo bảng lưu trữ đơn hàng thanh toán tích xanh (Payment Orders)
CREATE TABLE IF NOT EXISTS payment_orders (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    order_code BIGINT NOT NULL UNIQUE,
    amount DECIMAL(15, 2) NOT NULL,
    package_type VARCHAR(30) NOT NULL DEFAULT 'LIFETIME',
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    payment_method VARCHAR(20) NOT NULL DEFAULT 'VNPAY',
    transaction_no VARCHAR(100) NULL,
    bank_code VARCHAR(50) NULL,
    description VARCHAR(255) NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NULL,
    paid_at TIMESTAMP WITH TIME ZONE NULL
);

CREATE INDEX IF NOT EXISTS idx_payment_orders_user ON payment_orders(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_code ON payment_orders(order_code);
