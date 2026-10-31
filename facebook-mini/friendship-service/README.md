# Friendship Service Module

Trái tim của tính năng "Mạng xã hội", quản lý sự liên kết giữa các người dùng (Social Graph).

## 🎯 Chức năng chính (Responsibilities)
1.  **Gửi & Nhận lời mời kết bạn:** Theo dõi trạng thái PENDING, ACCEPTED, REJECTED, BLOCKED.
2.  **Khám phá bạn chung (Mutual Friends):** Truy vấn đồ thị bạn bè phức tạp (Dự kiến phát triển).
3.  **Bảo vệ dữ liệu:** Đảm bảo không có lời mời kết bạn trùng lặp nhờ ràng buộc Database `UNIQUE (requester_id, receiver_id)`.

## 🛠️ Nền tảng Kỹ thuật
*   Spring Boot MVC
*   Spring Data JPA & PostgreSQL
*   Flyway Migration
*   Nhận `X-User-Id` trực tiếp từ API Gateway để định danh người dùng.

## ⚙️ Cấu hình
*   **Port mặc định:** `8083`
*   **Database Schema:** Quản lý bởi Flyway (`V1__Init_Friendship_Schema.sql`).
