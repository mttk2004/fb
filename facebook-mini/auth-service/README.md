# Auth Service Module

Trái tim bảo mật của hệ thống, nơi chịu trách nhiệm cấp phát "Vé thông hành" cho người dùng.

## 🎯 Chức năng chính (Responsibilities)
1.  **Đăng ký (Register):** Tiếp nhận thông tin, mã hóa mật khẩu một chiều bằng thuật toán **BCrypt** và lưu xuống Database.
2.  **Đăng nhập (Login):** Đối chiếu mật khẩu. Nếu hợp lệ, sử dụng thuật toán HMAC-SHA256 để ký và phát hành **JSON Web Token (JWT)**.
3.  **Quản lý thông tin đăng nhập:** Quản lý bảng `users` (chỉ chứa các trường phục vụ xác thực bảo mật như username, password hash).

## 🛠️ Nền tảng Kỹ thuật
*   Spring Boot MVC (Tomcat)
*   Spring Security 6
*   Spring Data JPA & Hibernate
*   JJWT (Java JWT)

## ⚙️ Cấu hình
*   **Port mặc định:** `8081`
*   **Cơ sở dữ liệu:** Kết nối tới PostgreSQL.
*   **Biến môi trường:** Yêu cầu `POSTGRES_*` và `JWT_*` từ file `.env`.
*   Tự động sinh bảng bằng `ddl-auto: update` (Sẽ thay thế bằng Flyway trong tương lai).
