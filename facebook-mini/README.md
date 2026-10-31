# Facebook Mini - Microservices Monorepo (v2)

Một dự án mạng xã hội thu nhỏ (MVP) áp dụng kiến trúc Microservices hiện đại, tuân thủ các nguyên tắc thiết kế **Clean Code**, **Event-Driven Architecture** và **First-Principles Thinking**.

## 🏗️ Kiến trúc Hệ thống (Architecture)

Dự án được tổ chức theo mô hình **Monorepo**, bao gồm các module sau:

*   **`api-gateway`** (Port 8080): Trái tim định tuyến. Bọc lớp bảo mật Global Auth Filter kiểm tra JWT và trang bị lá chắn **Rate Limiting (Redis Token Bucket)** chống DDOS/Brute-force.
*   **`auth-service`** (Port 8081): Dịch vụ định danh. Quản lý việc Đăng ký, Đăng nhập (với mật khẩu băm BCrypt) và cấp phát JWT.
*   **`user-service`** (Port 8082): Quản lý Hồ sơ người dùng (Profiles). Tự động tạo hồ sơ thông qua thông điệp Kafka khi có User mới đăng ký.
*   **`friendship-service`** (Port 8083): Quản lý vòng tròn quan hệ (Social Graph). Nơi kết nối những người dùng lại với nhau.
*   **`post-service`** (Port 8084): Quản lý Bài viết, Tương tác (Like/Comment), Thuật toán News Feed CQRS kết hợp bộ nhớ đệm **Redis Cache-Aside**.
*   **`media-service`** (Port 8085): Quản lý tải lên hình ảnh/video qua Cloud Storage (MinIO/S3).
*   **`notification-service`** (Port 8086): Đẩy thông báo thời gian thực (Real-time) qua WebSockets & STOMP Broker.
*   **`search-service`** (Port 8087): Bộ máy tìm kiếm toàn văn bản (Full-text Search) siêu tốc đồng bộ qua Kafka sử dụng **Elasticsearch**.
*   **`common-lib`**: Thư viện dùng chung chứa `GlobalExceptionHandler`, `ApiResponse`, `PagedResponse`, DTOs, Security và các tiện ích cốt lõi.

## 🛠️ Công nghệ sử dụng (Tech Stack)
*   **Core:** Java 21, Spring Boot 3.3.x, Spring Cloud Gateway 2023.x
*   **Database:** PostgreSQL (Relational)
*   **Search Engine:** Elasticsearch 8.x (Full-Text Search CQRS)
*   **Caching & Protection:** Redis 7.x (Cache-Aside & Token Bucket Rate Limiting)
*   **Message Broker:** Apache Kafka (KRaft mode) để giao tiếp bất đồng bộ.
*   **Cloud Storage:** MinIO (Amazon S3 Compatible)
*   **Real-time:** Spring WebSockets & STOMP Protocol
*   **Clean Code & Utilities:** 
    *   **MapStruct:** Mapping Object tự động tốc độ cao.
    *   **Flyway:** Quản lý lịch sử thay đổi phiên bản Database (Migrations).
    *   **Lombok:** Giảm thiểu boilerplate code.
    *   **JJWT:** Mã hóa chữ ký JSON Web Tokens.
*   **Hạ tầng:** Docker & Docker Compose

## 🚀 Hướng dẫn khởi chạy (Getting Started)

Dự án hỗ trợ 2 chế độ khởi chạy tùy theo nhu cầu:

---

### 🌟 Cách 1: Khởi chạy 1 chạm toàn bộ hệ thống (Demo & Production Mode - Khuyên dùng)
*Phù hợp khi bạn muốn chạy thử toàn bộ hệ thống, demo, hoặc bàn giao mà **không cần mở từng terminal** để chạy 8 microservices.*

**Bước 1:** Đóng gói toàn bộ mã nguồn thành file `.jar`:
```bash
./mvnw clean package -DskipTests
```

**Bước 2:** Khởi chạy toàn bộ **13 containers** (5 hạ tầng + 8 microservices) bằng Docker Compose:
```bash
docker-compose -f docker/docker-compose.prod.yml up -d --build
```

**Bước 3:** Kiểm tra trạng thái hoạt động:
```bash
docker ps
```
*(Cả 13 containers đều ở trạng thái `Up`, cổng API Gateway mở tại `http://localhost:8080`).*

---

### 💻 Cách 2: Chế độ Lập trình viên (Local Development / Debug Mode)
*Phù hợp khi bạn đang viết code, cần đặt Breakpoint để Debug hoặc dùng tính năng Hot-reload trên IDE mà không muốn build lại Docker Image mỗi khi sửa code.*

**Bước 1:** Chỉ khởi động 5 dịch vụ hạ tầng (Postgres, Redis, Kafka, MinIO, Elasticsearch):
```bash
docker-compose -f docker/docker-compose.yml up -d
```

**Bước 2:** Thiết lập Biến môi trường:
```bash
cp .env.example .env
```

**Bước 3:** Build mã nguồn:
```bash
./mvnw clean install
```

**Bước 4:** Khởi chạy các Service cần thiết trên IDE hoặc terminal:
1.  `GatewayApplication` (Port 8080)
2.  `AuthApplication` (Port 8081)
3.  `UserApplication` (Port 8082)
4.  `FriendshipApplication` (Port 8083)
5.  `PostApplication` (Port 8084)
6.  `MediaApplication` (Port 8085)
7.  `NotificationApplication` (Port 8086)
8.  `SearchApplication` (Port 8087)

---
*Phiên bản v2: Hệ sinh thái Microservices hoàn chỉnh với 8 services, News Feed CQRS, Lưu trữ ảnh S3, Thông báo Real-time WebSockets, Elasticsearch Full-Text Search và Lá chắn Redis Rate Limiting.*
