# Facebook Mini - Frontend SPA (React + TypeScript + Vite)

Ứng dụng web Single Page Application (SPA) mô phỏng mạng xã hội Facebook Mini, kết nối tới hệ sinh thái Spring Boot Microservices thông qua API Gateway.

---

## 🚀 Công Nghệ Sử Dụng (Tech Stack)

* **Framework & Build:** React 18, TypeScript, Vite
* **Styling & UI:** Tailwind CSS, Lucide React, Radix UI Primitives
* **Server State & Caching:** TanStack Query v5 (Keyset Cursor Pagination, Optimistic Updates)
* **Client State:** Zustand (Auth tokens, User profile, Dark/Light mode)
* **HTTP Client:** Axios (Mutex Queue Silent Refresh Token Rotation)
* **Realtime:** `@stomp/stompjs` (STOMP over WebSocket)
* **Toasts & Feedback:** Sonner

---

## 🛠️ Cài Đặt & Khởi Chạy (Getting Started)

### 1. Cài đặt dependencies:
```bash
npm install
```

### 2. Cấu hình biến môi trường:
Tạo file `.env` từ `.env.example`:
```bash
cp .env.example .env
```

Nội dung `.env`:
```env
VITE_API_GATEWAY_URL=http://localhost:8080
VITE_WS_GATEWAY_URL=ws://localhost:8080/ws/notifications
```

### 3. Chạy môi trường phát triển (Dev Server):
```bash
npm run dev
```
Ứng dụng sẽ chạy tại địa chỉ: `http://localhost:3000`

### 4. Build sản phẩm (Production Build):
```bash
npm run build
```

---

## 📱 Tính Năng Chính (Core Features)

1. **Xác thực & Bảo mật (Auth & Session):**
   * Đăng nhập, Đăng ký, Đăng xuất.
   * Cơ chế tự động làm mới token ngầm (Silent Refresh Token Rotation).
   * Tự động đồng bộ hồ sơ cá nhân sau đăng nhập (Post-Login Profile Hydration).
   * Bộ chuyển đổi tài khoản mẫu (Demo Account Switcher).

2. **Bảng tin Newsfeed (Infinite Feed):**
   * Phân trang dạng con trỏ (Keyset Cursor Pagination).
   * Trình tạo bài viết đa ảnh (`POST /api/v1/media/upload-multiple`).
   * Lưới ảnh thông minh (`MediaGrid` 1, 2, 3, 4, 5+ ảnh) kèm Lightbox xem toàn màn hình.
   * Thả tim bài viết tức thì (Optimistic UI Like/Unlike).

3. **Bình luận 2 tầng (Nested Comments):**
   * Bình luận bài viết và trả lời bình luận con.
   * Thích/bỏ thích bình luận.

4. **Mạng lưới bạn bè (Friendship System):**
   * Danh sách bạn bè hiện tại, Lời mời kết bạn đang chờ, Gợi ý bạn bè.
   * Thao tác Gửi, Đồng ý, Từ chối, Hủy lời mời, Hủy kết bạn (Unfriend).
   * Badge đếm số lời mời kết bạn chưa duyệt trên Top Navbar.

5. **Trang cá nhân (User Profile):**
   * Xem và chỉnh sửa Bio, địa chỉ, ngày sinh, giới tính.
   * Thay đổi ảnh đại diện (Avatar) và ảnh bìa (Cover).
   * Dòng thời gian bài viết cá nhân trên tường.

6. **Thông báo Realtime (STOMP WebSocket):**
   * Kết nối WebSocket qua API Gateway (`ws://localhost:8080/ws/notifications`).
   * Nhận thông báo đẩy trực tiếp qua Toast và badge số lượng chưa đọc.
