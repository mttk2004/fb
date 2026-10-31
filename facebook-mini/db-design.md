Dưới đây là thiết kế cơ sở dữ liệu quan hệ (phù hợp với PostgreSQL hoặc MySQL) cho hệ thống **Facebook-mini**, bao gồm các tính năng cốt lõi: Quản lý người dùng, Kết bạn, Bài đăng (kèm ảnh/video), Bình luận đa cấp, Tương tác (Reactions) và Thông báo.

---

### 1. Sơ đồ thực thể & Thiết kế bảng (Tables & Schema)

#### 1.1. Bảng người dùng (`users`)

Lưu trữ thông tin xác thực và hồ sơ cơ bản.

```sql
CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    avatar_url TEXT,
    bio TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

```

---

#### 1.2. Bảng quan hệ bạn bè (`friendships`)

Quản lý trạng thái kết bạn (gửi lời mời, chấp nhận, từ chối, chặn).

```sql
CREATE TABLE friendships (
    id BIGSERIAL PRIMARY KEY,
    requester_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addressee_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- 'PENDING', 'ACCEPTED', 'DECLINED', 'BLOCKED'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_friendship UNIQUE (requester_id, addressee_id),
    CONSTRAINT chk_different_users CHECK (requester_id <> addressee_id)
);

CREATE INDEX idx_friendships_user_status ON friendships(requester_id, addressee_id, status);

```

---

#### 1.3. Bảng bài đăng & media (`posts`, `post_media`)

Hỗ trợ văn bản, phạm vi hiển thị (quyền riêng tư) và đính kèm nhiều hình ảnh/video.

```sql
CREATE TABLE posts (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT,
    privacy VARCHAR(20) DEFAULT 'PUBLIC', -- 'PUBLIC', 'FRIENDS', 'PRIVATE'
    is_deleted BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_posts_user_created ON posts(user_id, created_at DESC) WHERE is_deleted = FALSE;

CREATE TABLE post_media (
    id BIGSERIAL PRIMARY KEY,
    post_id BIGINT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    media_url TEXT NOT NULL,
    media_type VARCHAR(20) NOT NULL, -- 'IMAGE', 'VIDEO'
    position INT DEFAULT 0, -- Thứ tự sắp xếp ảnh/video
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_post_media_post_id ON post_media(post_id);

```

---

#### 1.4. Bảng bình luận (`comments`)

Hỗ trợ bình luận lồng nhau (nested comments) thông qua `parent_id`.

```sql
CREATE TABLE comments (
    id BIGSERIAL PRIMARY KEY,
    post_id BIGINT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    parent_id BIGINT REFERENCES comments(id) ON DELETE CASCADE, -- NULL nếu là bình luận gốc
    content TEXT NOT NULL,
    is_deleted BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_comments_post_created ON comments(post_id, created_at ASC) WHERE is_deleted = FALSE;
CREATE INDEX idx_comments_parent_id ON comments(parent_id);

```

---

#### 1.5. Bảng tương tác (`reactions`)

Sử dụng thiết kế đa hình (Polymorphic) để tái sử dụng một bảng duy nhất cho cả bài viết (`POST`) và bình luận (`COMMENT`).

```sql
CREATE TABLE reactions (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_type VARCHAR(20) NOT NULL, -- 'POST', 'COMMENT'
    target_id BIGINT NOT NULL,        -- post_id hoặc comment_id tương ứng
    type VARCHAR(20) NOT NULL,        -- 'LIKE', 'LOVE', 'HAHA', 'WOW', 'SAD', 'ANGRY'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_user_reaction UNIQUE (user_id, target_type, target_id)
);

CREATE INDEX idx_reactions_target ON reactions(target_type, target_id);

```

---

#### 1.6. Bảng thông báo (`notifications`)

Lưu trữ thông báo khi có tương tác, kết bạn, hoặc bình luận mới.

```sql
CREATE TABLE notifications (
    id BIGSERIAL PRIMARY KEY,
    recipient_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, -- Người nhận thông báo
    actor_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,     -- Người tạo ra hành động
    action_type VARCHAR(50) NOT NULL, -- 'FRIEND_REQUEST', 'POST_REACT', 'COMMENT_REACT', 'POST_COMMENT'
    target_type VARCHAR(20),          -- 'POST', 'COMMENT', 'USER'
    target_id BIGINT,                 -- ID đối tượng liên quan
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_notifications_recipient ON notifications(recipient_id, created_at DESC);

```

---

### 2. Các điểm cần lưu ý khi mở rộng (Scaling & Optimization)

1. **Hiển thị Bảng tin (News Feed)**:
* **Fan-out on Read (Kéo dữ liệu)**: Khi người dùng mở app, truy vấn lấy danh sách bạn bè, sau đó query bài viết mới nhất từ bạn bè. Phù hợp cho hệ thống nhỏ/vừa.
* **Fan-out on Write (Đẩy dữ liệu qua Redis)**: Khi một bài viết được đăng, đẩy `post_id` vào hàng đợi (Redis List/Sorted Set) của tất cả bạn bè để đọc nhanh với độ trễ O(1).


2. **Đếm số lượng tương tác (Like/Comment count)**:
* Với lượng truy cập lớn, việc chạy `COUNT(*)` trên bảng `reactions` hay `comments` sẽ gây nghẽn. Có thể bổ sung cột cache `like_count`, `comment_count` trực tiếp vào bảng `posts` và cập nhật bất đồng bộ hoặc thông qua Redis/Database Trigger.


3. **Phân trang (Pagination)**:
* Tránh dùng `OFFSET` lớn (ví dụ `LIMIT 10 OFFSET 10000`). Nên sử dụng **Cursor-based Pagination** dựa trên `created_at` hoặc `id` (ví dụ: `WHERE created_at < :last_seen_time ORDER BY created_at DESC LIMIT 10`).
