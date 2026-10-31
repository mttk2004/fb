# Common Library Module

Đây là **Bộ xương sống (Spine)** của toàn bộ kiến trúc Microservices. Thay vì copy-paste các đoạn code giống nhau rải rác khắp hàng chục services, chúng ta gom chúng lại tại đây.

## 🎯 Thành phần cốt lõi (Core Components)

1.  **`ApiResponse<T>`**: 
    *   Chuẩn hóa định dạng JSON trả về cho toàn hệ thống (bao gồm `timestamp`, `traceId`, `data`, và `errorDetail`).
2.  **`GlobalExceptionHandler`**: 
    *   Bắt mọi lỗi văng ra từ hệ thống (kể cả lỗi nghiệp vụ hay lỗi hệ thống) và bọc chúng lại thành `ApiResponse` sạch sẽ.
3.  **`BaseEntity`**: 
    *   Sử dụng `@MappedSuperclass` và JPA Auditing để tự động điền các cột `createdAt`, `updatedAt` cho mọi bảng trong DB.
    *   Tích hợp cờ `deleted` để hỗ trợ cơ chế Soft Delete.
4.  **`JwtService`**: 
    *   Chứa logic parse và kiểm tra chữ ký JWT, được sử dụng bởi cả `auth-service` (để tạo vé) và `api-gateway` (để soát vé).

## ⚠️ Lưu ý quan trọng
*   Module này **KHÔNG** phải là một ứng dụng Spring Boot chạy độc lập. Nó không có class chứa hàm `main()`.
*   Nó được đóng gói thành file thư viện `.jar` thông thường (`spring-boot-maven-plugin` đã được gỡ bỏ khỏi POM của module này).
*   Các module khác sẽ khai báo `<dependency>` tới `common-lib` để tái sử dụng mã nguồn.
