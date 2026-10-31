Dưới đây là bản thiết kế hệ thống và kế hoạch triển khai chi tiết cho dự án **Facebook Mini (Classic MVP)** theo kiến trúc **Microservices** hiện đại với **Spring Boot (Java 21+, Virtual Threads)**.

---

### 1. Phân rã nghiệp vụ & Bounded Contexts (Microservices)

Hệ thống được chia thành các service độc lập theo nguyên lý *Database-per-Service*:

```
                           +------------------------+
                           |   Client (Web / App)   |
                           +-----------+------------+
                                       |
                                       v
                     +------------------------------------+
                     | Spring Cloud API Gateway / Envoy   |
                     |  - Rate Limiting (Redis)           |
                     |  - JWT Authentication Verification |
                     |  - Routing & Load Balancing        |
                     +-----------------+------------------+
                                       |
        +---------------+--------------+---------------+---------------+
        |               |              |               |               |
        v               v              v               v               v
+---------------+ +------------+ +------------+ +------------+ +---------------+
| Auth Service  | | User/Profile| | Friendship | | Post & Wall| |  Feed Service |
| (OAuth2/OIDC) | |  Service   | |  Service   | |  Service   | |(Push/Pull Agg)|
+---------------+ +------------+ +------------+ +------------+ +---------------+
        |               |              |               |               |
        +---------------+--------------+---------------+---------------+
                                       |
                 Event Bus: Apache Kafka (Outbox Pattern / CDC)
                                       |
        +------------------------------+-------------------------------+
        |                                                              |
        v                                                              v
+-------------------------------+              +-------------------------------+
|     Interaction Service       |              |     Notification Service      |
|    (Likes, Comments, Counts)  |              |     (SSE, WebSocket, Email)   |
+-------------------------------+              +-------------------------------+

```

1. **API Gateway & Auth Service**:
* Quản lý xác thực tập trung (JWT / OAuth2). Xác thực token ở Gateway trước khi route vào internal network.
* Rate limiting qua Redis token-bucket.


2. **User & Profile Service**:
* Quản lý thông tin tài khoản, tiểu sử, trường học, avatar, quyền riêng tư.
* Database: PostgreSQL / MySQL.


3. **Friendship (Social Graph) Service**:
* Quản lý quan hệ bạn bè (Gửi lời mời, chấp nhận, huỷ kết bạn, danh sách bạn bè, bạn chung).
* Database: PostgreSQL (bảng `friendships` với index đa chiều) hoặc Neo4j cho truy vấn đồ thị bạn bè phức tạp.


4. **Post & Wall Service**:
* Đăng bài viết (text, ảnh), quản lý tường nhà cá nhân (Personal Wall), thiết lập chế độ hiển thị (Public, Friends-only).
* Database: PostgreSQL / MySQL + Document store (MongoDB) cho dynamic content.


5. **News Feed Service**:
* Tổng hợp và phân phối dòng thời gian (Timeline) cho người dùng.
* Lưu trữ & Caching: Redis Sorted Sets (`ZSET`) lưu trữ feed theo `timestamp:post_id`.


6. **Interaction Service**:
* Quản lý lượt thích (Likes) và bình luận (Comments) đa cấp.
* Kỹ thuật: Batch write & Redis HyperLogLog / Counter để giảm tải ghi trực tiếp vào DB.


7. **Notification Service**:
* Nhận sự kiện từ Kafka và gửi thông báo thời gian thực qua Server-Sent Events (SSE) hoặc WebSocket.


8. **Media / Asset Service**:
* Sinh Presigned URL tải ảnh trực tiếp lên MinIO/AWS S3, xử lý resize và nén ảnh ngầm qua background worker.



---

### 2. Các mẫu kiến trúc & Kỹ thuật nâng cao giải quyết trong dự án

#### A. Kiến trúc News Feed: Chiến lược Fan-out kết hợp (Hybrid Push-Pull)

* **Người dùng thông thường (Follower < 5,000 - Fan-out on Write / Push Model)**:
* Khi User A đăng bài, sự kiện `PostCreatedEvent` được gửi lên Kafka.
* *Feed Service* lắng nghe sự kiện, lấy danh sách bạn bè của A từ *Friendship Service* và ghi `post_id` vào Redis `ZSET` của từng người bạn (`LPUSH/ZADD feed:user_id timestamp post_id`).
* Khi bạn của A mở trang chủ, đọc trực tiếp Feed từ Redis với độ trễ cực thấp $O(1)$.


* **Người dùng nhiều quan hệ / Celebrities (Fan-out on Read / Pull Model)**:
* Bài viết không đẩy ngay vào Redis của hàng chục nghìn bạn bè.
* Khi người xem tải trang chủ, hệ thống sẽ thực hiện hợp nhất (Merge & Sort) bài viết của người nổi tiếng với danh sách Feed sẵn có trong cache.



#### B. Đảm bảo tính nhất quán dữ liệu: Transactional Outbox & Saga Pattern

* **Transactional Outbox Pattern**:
* Tránh lỗi lệch dữ liệu giữa Database và Message Broker (Kafka) khi tạo bài viết hoặc kết bạn.
* Lưu bản ghi nghiệp vụ và bản ghi `outbox_events` trong cùng một transaction ở cơ sở dữ liệu.
* Dùng **Debezium (CDC)** hoặc Spring `@Scheduled` poller để đọc bảng Outbox và publish sang Kafka an toàn tuyệt đối (At-least-once delivery).


* **Choreography / Orchestration Saga**:
* Xử lý các quy trình đa dịch vụ (Ví dụ: Chấp nhận kết bạn $\rightarrow$ Friendship Service cập nhật trạng thái $\rightarrow$ Feed Service làm mới mối liên kết $\rightarrow$ Notification Service gửi thông báo).



#### C. Tối ưu hiệu năng với Spring Boot hiện đại (Virtual Threads & Project Loom)

* Kích hoạt Virtual Threads (`spring.threads.virtual.enabled=true`) để xử lý hàng chục nghìn kết nối đồng thời với mô hình I/O blocking truyền thống mà không tốn tài nguyên hệ điều hành như Platform Threads trước đây.
* Sử dụng **Resilience4j** cho Circuit Breaker, Retry và Fallback khi gọi REST/gRPC giữa các service.

#### D. Tracing & Quan sát hệ thống (Observability)

* Tích hợp **Micrometer Tracing** + **OpenTelemetry** để theo dõi vết yêu cầu (Trace ID / Span ID) xuyên suốt qua API Gateway, các microservices và Kafka events.
* Dashboard trực quan hóa với Prometheus & Grafana.

---

### 3. Thiết kế luồng dữ liệu chính

```
[User tạo bài viết]
       |
       v (1) POST /api/v1/posts
[API Gateway] -> [Post Service]
                     |
                     +---> (2) Ghi bài viết + Outbox Record vào Post DB (ACID)
                     |
                     +---> (3) CDC (Debezium) / Message Relay
                                     |
                                     v (4) Publish `PostCreatedEvent`
                              [Apache Kafka]
                               /          \
                              /            \
                             v              v
               [Feed Service]               [Notification Service]
                     |                               |
          (5) Lấy danh sách bạn bè         (7) Tìm người được gắn thẻ / bạn thân
          (6) Ghi vào Redis ZSET Feed      (8) Push qua SSE / WebSocket tới Client

```

---

### 4. Kế hoạch triển khai (Roadmap 5 giai đoạn)

| Giai đoạn | Mục tiêu chính | Nhiệm vụ kỹ thuật |
| --- | --- | --- |
| **Giai đoạn 1: Nền tảng & Xác thực** | Thiết lập hạ tầng cơ bản và luồng Auth | - Docker Compose cho Postgres, Redis, Kafka, MinIO.<br>

<br>- Xây dựng **Auth Service** (Spring Security 6, JWT, Refresh Token).<br>

<br>- Cấu hình **Spring Cloud Gateway** với định tuyến và kiểm tra token. |
| **Giai đoạn 2: User & Social Graph** | Xử lý quan hệ bạn bè | - Xây dựng **User Service** và **Friendship Service**.<br>

<br>- Triển khai thuật toán tìm bạn chung (Mutual Friends) và gợi ý bạn bè.<br>

<br>- Áp dụng Cache-aside pattern cho profile và friend list bằng Redis. |
| **Giai đoạn 3: Post & Feed Engine** | Lõi phân phối nội dung | - Xây dựng **Post Service** với Transactional Outbox.<br>

<br>- Cấu hình Kafka cluster và Schema Registry (Avro/JSON).<br>

<br>- Xây dựng **Feed Service** sử dụng Redis Sorted Sets cho Timeline. |
| **Giai đoạn 4: Tương tác & Realtime** | Hoàn thiện tương tác mạng xã hội | - Xây dựng **Interaction Service** (Optimistic Locking, chống đếm sai số lượng like).<br>

<br>- Xây dựng **Notification Service** hỗ trợ Server-Sent Events (SSE).<br>

<br>- Upload ảnh trực tiếp qua Presigned URL (S3/MinIO). |
| **Giai đoạn 5: Tối ưu & Vận hành** | Nâng cao chất lượng hệ thống | - Kích hoạt Virtual Threads, benchmark với JMeter / k6.<br>

<br>- Cấu hình Resilience4j (Circuit Breakers).<br>

<br>- Tích hợp Prometheus, Grafana, OpenTelemetry cho Distributed Tracing. |

---

### 5. Khuyến nghị Stack công nghệ thực tế

* **Backend**: Java 21+, Spring Boot 4.x, Spring Data JPA, Spring Cloud Gateway, Resilience4j.
* **Data & Cache**: PostgreSQL (quan hệ), Redis (Cache & Sorted Set Feed), MinIO (Object Storage).
* **Messaging**: Apache Kafka + Kafka Streams.
* **Monitoring**: OpenTelemetry, Micrometer, Prometheus, Grafana, Zipkin / Tempo.
* **Containerization**: Docker, Docker Compose (cho môi trường dev/local).
