# API Gateway Module

Đóng vai trò là "Người gác cổng" (Single Entry Point) cho toàn bộ hệ thống Facebook Mini.

## 🎯 Chức năng chính (Responsibilities)
1.  **Định tuyến (Routing):** Điều hướng mọi request từ Client (như Mobile App, Web React) đến đúng các Microservices ẩn bên trong.
    *   Ví dụ: `/api/v1/auth/**` $\rightarrow$ `auth-service` (cổng 8081).
2.  **Bộ lọc Bảo mật (Global Auth Filter):** 
    *   Chặn mọi request (trừ các endpoint public như Đăng ký/Đăng nhập).
    *   Giải mã và kiểm chứng tính hợp lệ của thẻ JWT (Access Token).
    *   Kỹ thuật **Token Relay**: Bóc tách `userId` từ JWT và gắn vào Header `X-User-Id` trước khi đẩy request xuống các service bên dưới, giúp các service con không cần phải tự giải mã JWT nữa.

## 🛠️ Nền tảng Kỹ thuật
*   Khác với các service thông thường, Gateway được xây dựng trên nền tảng **Spring WebFlux (Non-blocking/Reactive)** kết hợp với Netty Server để có thể chịu tải hàng chục nghìn kết nối đồng thời.
*   **Lưu ý:** Tuyệt đối không import thư viện `spring-boot-starter-web` (Spring MVC) vào module này để tránh xung đột kiến trúc.

## ⚙️ Cấu hình
*   **Port mặc định:** `8080`
*   **Biến môi trường:** Yêu cầu `JWT_SECRET_KEY` từ file `.env` để kiểm tra chữ ký Token.
