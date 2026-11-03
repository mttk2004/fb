#!/usr/bin/env python3
"""
Facebook Mini - Sample Data Seeder Script
Tự động nạp dữ liệu mẫu vào PostgreSQL, Elasticsearch và đồng bộ Redis Cache.
Có thể chạy độc lập hoặc thông qua scripts/seed-data.sh.
"""

import os
import sys
import json
import urllib.request
import urllib.error
import subprocess
import datetime

# Cấu hình dịch vụ
PG_USER = os.getenv("POSTGRES_USER", "kiet")
PG_DB = os.getenv("POSTGRES_DB", "facebook_mini_db")
PG_CONTAINER = os.getenv("PG_CONTAINER", "fb_mini_postgres")
REDIS_CONTAINER = os.getenv("REDIS_CONTAINER", "fb_mini_redis")
ES_URL = os.getenv("ELASTICSEARCH_URL", "http://localhost:9200")

# BCrypt hash của 'Password123!'
PASSWORD_HASH = "$2a$10$1Hftf35IZQH.lyrmy5wr5eJC36ndkwyal0jFzWkwcFg5OpOJZty5C"

USERS = [
    {
        "user_id": "5980101c-4cbb-404d-9fde-2bd166541ea4",
        "username": "kiettest",
        "email": "kiettest@example.com",
        "full_name": "Tuấn Kiệt (Developer)",
        "first_name": "Tuấn",
        "last_name": "Kiệt",
        "avatar_url": "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=300&q=80",
        "cover_url": "https://images.unsplash.com/photo-1707343843437-caacff5cfa74?auto=format&fit=crop&w=1200&q=80",
        "bio": "Software Engineer đam mê kiến trúc Microservices & Distributed Systems. Chào mừng đến với Facebook Mini!",
        "dob": "2000-05-15",
        "gender": "MALE"
    },
    {
        "user_id": "11111111-1111-1111-1111-111111111111",
        "username": "john_doe",
        "email": "john_doe@facebookmini.local",
        "full_name": "John Doe",
        "first_name": "John",
        "last_name": "Doe",
        "avatar_url": "https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&w=300&q=80",
        "cover_url": "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=80",
        "bio": "Senior Backend Specialist. Kafka, Redis, PostgreSQL & Spring Boot 3.",
        "dob": "1996-08-20",
        "gender": "MALE"
    },
    {
        "user_id": "22222222-2222-2222-2222-222222222222",
        "username": "alice_smith",
        "email": "alice_smith@facebookmini.local",
        "full_name": "Alice Smith",
        "first_name": "Alice",
        "last_name": "Smith",
        "avatar_url": "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=300&q=80",
        "cover_url": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80",
        "bio": "Product Designer & Travel Lover 📸✨ Luôn kiếm tìm vẻ đẹp trong những điều giản đơn.",
        "dob": "1999-10-22",
        "gender": "FEMALE"
    },
    {
        "user_id": "33333333-3333-3333-3333-333333333333",
        "username": "alex_morgan",
        "email": "alex_morgan@facebookmini.local",
        "full_name": "Alex Morgan",
        "first_name": "Alex",
        "last_name": "Morgan",
        "avatar_url": "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80",
        "cover_url": "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80",
        "bio": "Cloud Architect & DevOps Engineer. Kubernetes, Docker, CI/CD automation.",
        "dob": "1995-03-08",
        "gender": "MALE"
    },
    {
        "user_id": "44444444-4444-4444-4444-444444444444",
        "username": "linh_dan",
        "email": "linh_dan@facebookmini.local",
        "full_name": "Nguyễn Linh Đan",
        "first_name": "Linh Đan",
        "last_name": "Nguyễn",
        "avatar_url": "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80",
        "cover_url": "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1200&q=80",
        "bio": "Product Manager tại Tech Startup. Thích đọc sách, cà phê và chạy bộ cuối tuần ☕️🏃‍♀️",
        "dob": "1997-12-14",
        "gender": "FEMALE"
    },
    {
        "user_id": "55555555-5555-5555-5555-555555555555",
        "username": "minh_tri",
        "email": "minh_tri@facebookmini.local",
        "full_name": "Trần Minh Trí",
        "first_name": "Minh Trí",
        "last_name": "Trần",
        "avatar_url": "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80",
        "cover_url": "https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1200&q=80",
        "bio": "Mobile Developer (Flutter & Swift). Đam mê nhiếp ảnh phong cảnh và cắm trại ngoài trời 🏕️",
        "dob": "1998-04-30",
        "gender": "MALE"
    },
    {
        "user_id": "66666666-6666-6666-6666-666666666666",
        "username": "emma_watson",
        "email": "emma_watson@facebookmini.local",
        "full_name": "Emma Watson",
        "first_name": "Emma",
        "last_name": "Watson",
        "avatar_url": "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=300&q=80",
        "cover_url": "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1200&q=80",
        "bio": "Content Creator & Food Reviewer 🍜🍰 Khám phá mọi ngõ ngách ẩm thực Việt Nam.",
        "dob": "2001-09-18",
        "gender": "FEMALE"
    },
    {
        "user_id": "77777777-7777-7777-7777-777777777777",
        "username": "david_beckham",
        "email": "david_beckham@facebookmini.local",
        "full_name": "David Beckham",
        "first_name": "David",
        "last_name": "Beckham",
        "avatar_url": "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=300&q=80",
        "cover_url": "https://images.unsplash.com/photo-1508739773434-c26b3d09e071?auto=format&fit=crop&w=1200&q=80",
        "bio": "Thể thao, gym, bóng đá và phong cách sống lành mạnh. Never give up! ⚽️🔥",
        "dob": "1994-05-02",
        "gender": "MALE"
    }
]

FRIENDSHIPS = [
    # kiettest có 3 bạn bè đã kết nối:
    {"r_id": "5980101c-4cbb-404d-9fde-2bd166541ea4", "e_id": "11111111-1111-1111-1111-111111111111", "status": "ACCEPTED"},
    {"r_id": "5980101c-4cbb-404d-9fde-2bd166541ea4", "e_id": "22222222-2222-2222-2222-222222222222", "status": "ACCEPTED"},
    {"r_id": "5980101c-4cbb-404d-9fde-2bd166541ea4", "e_id": "55555555-5555-5555-5555-555555555555", "status": "ACCEPTED"},

    # 2 lời mời kết bạn gửi TỚI kiettest đang chờ duyệt:
    {"r_id": "33333333-3333-3333-3333-333333333333", "e_id": "5980101c-4cbb-404d-9fde-2bd166541ea4", "status": "PENDING"},
    {"r_id": "66666666-6666-6666-6666-666666666666", "e_id": "5980101c-4cbb-404d-9fde-2bd166541ea4", "status": "PENDING"},

    # Lời mời kết bạn từ kiettest gửi đi:
    {"r_id": "5980101c-4cbb-404d-9fde-2bd166541ea4", "e_id": "77777777-7777-7777-7777-777777777777", "status": "PENDING"},

    # Quan hệ chéo giữa các user (để hiển thị bạn chung / friend suggestions):
    {"r_id": "11111111-1111-1111-1111-111111111111", "e_id": "22222222-2222-2222-2222-222222222222", "status": "ACCEPTED"},
    {"r_id": "11111111-1111-1111-1111-111111111111", "e_id": "44444444-4444-4444-4444-444444444444", "status": "ACCEPTED"},
    {"r_id": "22222222-2222-2222-2222-222222222222", "e_id": "44444444-4444-4444-4444-444444444444", "status": "ACCEPTED"},
    {"r_id": "55555555-5555-5555-5555-555555555555", "e_id": "44444444-4444-4444-4444-444444444444", "status": "ACCEPTED"},
]

POSTS = [
    {
        "id": "a0000001-0000-0000-0000-000000000001",
        "user_id": "11111111-1111-1111-1111-111111111111", # John Doe
        "content": "Vừa hoàn thiện xong cụm dịch vụ Microservices giao tiếp qua Apache Kafka và Event-Driven Architecture. Hệ thống phân tải cực kỳ mượt mà! Anh em nào thích trao đổi về Clean Architecture và Outbox Pattern thì giao lưu nhé 🚀💻",
        "visibility": "PUBLIC",
        "media_urls": [
            "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1000&q=80"
        ],
        "minutes_ago": 15
    },
    {
        "id": "a0000002-0000-0000-0000-000000000002",
        "user_id": "22222222-2222-2222-2222-222222222222", # Alice Smith
        "content": "Cuối tuần vi vu bán đảo Sơn Trà - Đà Nẵng. Không khí trong lành, biển xanh ngát tận chân trời 🌊🌅 Mọi người đã đi những bãi biển nào đẹp nhất miền Trung rồi?",
        "visibility": "PUBLIC",
        "media_urls": [
            "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1000&q=80",
            "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1000&q=80"
        ],
        "minutes_ago": 45
    },
    {
        "id": "a0000003-0000-0000-0000-000000000003",
        "user_id": "55555555-5555-5555-5555-555555555555", # Minh Trí
        "content": "Chuyến cắm trại ngắm dải ngân hà đêm qua tại đèo Hải Vân. Chụp được bầu trời đầy sao lung linh tuyệt đẹp! 🏕️✨",
        "visibility": "PUBLIC",
        "media_urls": [
            "https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1000&q=80",
            "https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=1000&q=80",
            "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1000&q=80"
        ],
        "minutes_ago": 120
    },
    {
        "id": "a0000004-0000-0000-0000-000000000004",
        "user_id": "44444444-4444-4444-4444-444444444444", # Linh Đan
        "content": "Góc làm việc mới decor lại xong với tông màu tối giản. Thêm một tách latte nóng là sẵn sàng cho buổi sprint planning sáng nay ☕️📚",
        "visibility": "PUBLIC",
        "media_urls": [
            "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1000&q=80",
            "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1000&q=80",
            "https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&w=1000&q=80",
            "https://images.unsplash.com/photo-1517048676732-d65bc937f952?auto=format&fit=crop&w=1000&q=80"
        ],
        "minutes_ago": 240
    },
    {
        "id": "a0000005-0000-0000-0000-000000000005",
        "user_id": "66666666-6666-6666-6666-666666666666", # Emma Watson
        "content": "Bánh xèo miền Tây giòn rụm cuốn rau rừng thơm nức mũi! Quán ruột hơn 10 năm tại bến Ninh Kiều, ai ghé Cần Thơ nhớ thử nha 😋🍲",
        "visibility": "PUBLIC",
        "media_urls": [
            "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1000&q=80"
        ],
        "minutes_ago": 360
    },
    {
        "id": "a0000006-0000-0000-0000-000000000006",
        "user_id": "33333333-3333-3333-3333-333333333333", # Alex Morgan
        "content": "Hôm nay triển khai cụm Elasticsearch 8.x với Sharding và Replica tối ưu cho hàng triệu bản ghi tìm kiếm toàn văn. Độ trễ truy vấn giảm từ 180ms xuống chỉ còn 12ms. Quá mỹ mãn! ⚡️🔥",
        "visibility": "PUBLIC",
        "media_urls": [],
        "minutes_ago": 500
    },
    {
        "id": "a0000007-0000-0000-0000-000000000007",
        "user_id": "5980101c-4cbb-404d-9fde-2bd166541ea4", # kiettest
        "content": "Chào mừng mọi người đến với nền tảng mạng xã hội Facebook Mini! Ứng dụng đã kết nối trọn vẹn qua Spring Cloud Gateway, JWT Refresh Token Rotation, Kafka Outbox và MinIO Object Storage. Chúc anh em trải nghiệm vui vẻ! 🎉✨",
        "visibility": "PUBLIC",
        "media_urls": [
            "https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1000&q=80"
        ],
        "minutes_ago": 600
    },
    {
        "id": "a0000008-0000-0000-0000-000000000008",
        "user_id": "77777777-7777-7777-7777-777777777777", # David Beckham
        "content": "Hoàn thành cự ly chạy 10km sáng Chủ nhật với pace 4:45. Thể lực ngày càng cải thiện. Hãy duy trì thói quen tập luyện mỗi ngày nhé anh em! 🏃‍♂️💪",
        "visibility": "PUBLIC",
        "media_urls": [
            "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=1000&q=80"
        ],
        "minutes_ago": 800
    },
    {
        "id": "a0000009-0000-0000-0000-000000000009",
        "user_id": "11111111-1111-1111-1111-111111111111", # John Doe
        "content": "Cuốn sách 'Designing Data-Intensive Applications' của Martin Kleppmann xứng đáng là kinh thánh cho bất kỳ kỹ sư backend nào muốn hiểu sâu về tính toàn vẹn và chịu lỗi trong hệ thống phân tán 📖",
        "visibility": "PUBLIC",
        "media_urls": [],
        "minutes_ago": 1200
    },
    {
        "id": "a0000010-0000-0000-0000-000000000010",
        "user_id": "22222222-2222-2222-2222-222222222222", # Alice Smith
        "content": "Bộ icon mới vẽ tay cho tính năng cảm xúc reaction trên Facebook Mini. Mọi người thích phong cách phẳng hiện đại (Flat Design) hay 3D Neumorphism hơn? 🎨",
        "visibility": "PUBLIC",
        "media_urls": [
            "https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=1000&q=80",
            "https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=1000&q=80"
        ],
        "minutes_ago": 1440
    }
]

COMMENTS = [
    {
        "id": "c0000001-0000-0000-0000-000000000001",
        "post_id": "a0000001-0000-0000-0000-000000000001",
        "user_id": "5980101c-4cbb-404d-9fde-2bd166541ea4", # kiettest
        "parent_id": None,
        "content": "Xịn quá John ơi! Bữa nào làm bài chia sẻ về cách xử lý idempotency khi consume Kafka message nhé anh!",
        "minutes_ago": 12
    },
    {
        "id": "c0000002-0000-0000-0000-000000000002",
        "post_id": "a0000001-0000-0000-0000-000000000001",
        "user_id": "11111111-1111-1111-1111-111111111111", # John Doe reply
        "parent_id": "c0000001-0000-0000-0000-000000000001",
        "content": "Nhất trí luôn Kiệt! Mình đang dùng Outbox Table kết hợp Unique Event ID trong PostgreSQL, rất an toàn và đảm bảo Exactly-Once delivery.",
        "minutes_ago": 8
    },
    {
        "id": "c0000003-0000-0000-0000-000000000003",
        "post_id": "a0000002-0000-0000-0000-000000000002",
        "user_id": "44444444-4444-4444-4444-444444444444", # Linh Đan
        "parent_id": None,
        "content": "Đẹp mê ly chị Alice ơi! Tuần sau em cũng bay ra Đà Nẵng chơi, cho em xin list quán ăn ngon với ạ ❤️",
        "minutes_ago": 35
    },
    {
        "id": "c0000004-0000-0000-0000-000000000004",
        "post_id": "a0000002-0000-0000-0000-000000000002",
        "user_id": "22222222-2222-2222-2222-222222222222", # Alice reply
        "parent_id": "c0000003-0000-0000-0000-000000000003",
        "content": "Inbox chị gửi link Google Maps tổng hợp hơn 20 quán ruột từ mì Quảng, bánh xèo đến hải sản tươi sống nhé Đan ơi!",
        "minutes_ago": 20
    },
    {
        "id": "c0000005-0000-0000-0000-000000000005",
        "post_id": "a0000007-0000-0000-0000-000000000007",
        "user_id": "11111111-1111-1111-1111-111111111111", # John Doe on kiettest's post
        "parent_id": None,
        "content": "Chúc mừng sản phẩm chính thức chạy trơn tru! Giao diện mượt mà và tốc độ phản hồi API rất nhanh 👍",
        "minutes_ago": 580
    },
    {
        "id": "c0000006-0000-0000-0000-000000000006",
        "post_id": "a0000007-0000-0000-0000-000000000007",
        "user_id": "22222222-2222-2222-2222-222222222222", # Alice on kiettest's post
        "parent_id": None,
        "content": "UI/UX rất sạch sẽ và hiện đại! Chúc dự án phát triển mạnh mẽ 🚀🎉",
        "minutes_ago": 550
    }
]

NOTIFICATIONS = [
    {
        "id": "d0000001-0000-0000-0000-000000000001",
        "recipient_id": "5980101c-4cbb-404d-9fde-2bd166541ea4",
        "actor_id": "11111111-1111-1111-1111-111111111111",
        "actor_name": "John Doe",
        "actor_avatar_url": "https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&w=300&q=80",
        "action_type": "LIKE",
        "target_id": "a0000007-0000-0000-0000-000000000007",
        "content": "đã thích bài viết của bạn.",
        "is_read": False,
        "minutes_ago": 10
    },
    {
        "id": "d0000002-0000-0000-0000-000000000002",
        "recipient_id": "5980101c-4cbb-404d-9fde-2bd166541ea4",
        "actor_id": "22222222-2222-2222-2222-222222222222",
        "actor_name": "Alice Smith",
        "actor_avatar_url": "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=300&q=80",
        "action_type": "COMMENT",
        "target_id": "a0000007-0000-0000-0000-000000000007",
        "content": "đã bình luận về bài viết của bạn: 'Chúc mừng dự án ra mắt thành công!'",
        "is_read": False,
        "minutes_ago": 25
    },
    {
        "id": "d0000003-0000-0000-0000-000000000003",
        "recipient_id": "5980101c-4cbb-404d-9fde-2bd166541ea4",
        "actor_id": "33333333-3333-3333-3333-333333333333",
        "actor_name": "Alex Morgan",
        "actor_avatar_url": "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80",
        "action_type": "FRIEND_REQUEST",
        "target_id": "33333333-3333-3333-3333-333333333333",
        "content": "đã gửi cho bạn một lời mời kết bạn.",
        "is_read": False,
        "minutes_ago": 40
    },
    {
        "id": "d0000004-0000-0000-0000-000000000004",
        "recipient_id": "5980101c-4cbb-404d-9fde-2bd166541ea4",
        "actor_id": "66666666-6666-6666-6666-666666666666",
        "actor_name": "Emma Watson",
        "actor_avatar_url": "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=300&q=80",
        "action_type": "FRIEND_REQUEST",
        "target_id": "66666666-6666-6666-6666-666666666666",
        "content": "đã gửi cho bạn một lời mời kết bạn.",
        "is_read": True,
        "minutes_ago": 120
    },
    {
        "id": "d0000005-0000-0000-0000-000000000005",
        "recipient_id": "5980101c-4cbb-404d-9fde-2bd166541ea4",
        "actor_id": "55555555-5555-5555-5555-555555555555",
        "actor_name": "Trần Minh Trí",
        "actor_avatar_url": "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80",
        "action_type": "FRIEND_ACCEPTED",
        "target_id": "55555555-5555-5555-5555-555555555555",
        "content": "đã chấp nhận lời mời kết bạn của bạn.",
        "is_read": True,
        "minutes_ago": 300
    }
]

def run_psql(sql):
    cmd = ["docker", "exec", "-i", PG_CONTAINER, "psql", "-U", PG_USER, "-d", PG_DB, "-v", "ON_ERROR_STOP=1"]
    res = subprocess.run(cmd, input=sql.encode('utf-8'), stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if res.returncode != 0:
        print("SQL Error:", res.stderr.decode('utf-8', errors='ignore'))
        return False
    return True

def main():
    print("=== BẮT ĐẦU NẠP DỮ LIỆU MẪU (SEEDING) ===")

    # Kiểm tra container PostgreSQL có đang chạy
    check_pg = subprocess.run(["docker", "ps", "--filter", f"name={PG_CONTAINER}", "--format", "{{.Names}}"], stdout=subprocess.PIPE)
    if PG_CONTAINER not in check_pg.stdout.decode():
        print(f"❌ Container {PG_CONTAINER} không chạy! Vui lòng khởi động Docker Compose trước.")
        sys.exit(1)

    now = datetime.datetime.now(datetime.timezone.utc)

    # 1. Nạp Users & User Profiles
    print("1. Đang nạp tài khoản và hồ sơ người dùng...")
    for u in USERS:
        # Users table
        sql_user = f"""
        INSERT INTO users (id, username, email, password_hash, is_active, deleted, created_at, registration_full_name)
        VALUES ('{u['user_id']}', '{u['username']}', '{u['email']}', '{PASSWORD_HASH}', true, false, NOW(), '{u['full_name']}')
        ON CONFLICT (id) DO UPDATE SET
            email = EXCLUDED.email,
            is_active = true,
            registration_full_name = EXCLUDED.registration_full_name;
        """
        run_psql(sql_user)

        # User profiles table
        p_id = f"prof-{u['username']}"
        bio_escaped = u['bio'].replace("'", "''")
        name_escaped = u['full_name'].replace("'", "''")
        first_escaped = u['first_name'].replace("'", "''")
        last_escaped = u['last_name'].replace("'", "''")
        sql_prof = f"""
        INSERT INTO user_profiles (id, user_id, username, full_name, first_name, last_name, avatar_url, cover_url, bio, dob, gender, deleted, created_at)
        VALUES ('{p_id}', '{u['user_id']}', '{u['username']}', '{name_escaped}', '{first_escaped}', '{last_escaped}', '{u['avatar_url']}', '{u['cover_url']}', '{bio_escaped}', '{u['dob']}', '{u['gender']}', false, NOW())
        ON CONFLICT (user_id) DO UPDATE SET
            username = EXCLUDED.username,
            full_name = EXCLUDED.full_name,
            first_name = EXCLUDED.first_name,
            last_name = EXCLUDED.last_name,
            avatar_url = EXCLUDED.avatar_url,
            cover_url = EXCLUDED.cover_url,
            bio = EXCLUDED.bio,
            dob = EXCLUDED.dob,
            gender = EXCLUDED.gender;
        """
        run_psql(sql_prof)

    # 1.1 Nạp cache hồ sơ liên dịch vụ (author_profiles_cache & user_profiles_cache)
    print("1.1. Đang nạp bộ đệm hồ sơ liên dịch vụ (Post & Friendship read models)...")
    for u in USERS:
        name_escaped = u['full_name'].replace("'", "''")
        avatar_val = f"'{u['avatar_url']}'" if u['avatar_url'] else "NULL"
        is_verified_val = "true" if u.get('is_verified', False) else "false"
        sql_cache = f"""
        INSERT INTO author_profiles_cache (user_id, username, display_name, avatar_url, is_verified, updated_at)
        VALUES ('{u['user_id']}', '{u['username']}', '{name_escaped}', {avatar_val}, {is_verified_val}, NOW())
        ON CONFLICT (user_id) DO UPDATE SET
            username = EXCLUDED.username,
            display_name = EXCLUDED.display_name,
            avatar_url = EXCLUDED.avatar_url,
            is_verified = EXCLUDED.is_verified,
            updated_at = NOW();

        INSERT INTO user_profiles_cache (user_id, username, display_name, avatar_url, is_verified, updated_at)
        VALUES ('{u['user_id']}', '{u['username']}', '{name_escaped}', {avatar_val}, {is_verified_val}, NOW())
        ON CONFLICT (user_id) DO UPDATE SET
            username = EXCLUDED.username,
            display_name = EXCLUDED.display_name,
            avatar_url = EXCLUDED.avatar_url,
            is_verified = EXCLUDED.is_verified,
            updated_at = NOW();
        """
        run_psql(sql_cache)

    # 2. Nạp Friendships & Friend Connections Cache
    print("2. Đang nạp đồ thị quan hệ bạn bè & kết nối 2 chiều...")
    for f in FRIENDSHIPS:
        f_id = f"f-{f['r_id'][:8]}-{f['e_id'][:8]}"
        sql_f = f"""
        INSERT INTO friendships (id, requester_id, receiver_id, status, deleted, created_at)
        VALUES ('{f_id}', '{f['r_id']}', '{f['e_id']}', '{f['status']}', false, NOW())
        ON CONFLICT DO NOTHING;
        """
        run_psql(sql_f)

        if f['status'] == 'ACCEPTED':
            sql_fc = f"""
            INSERT INTO friend_connections_cache (user_id, friend_id, created_at)
            VALUES ('{f['r_id']}', '{f['e_id']}', NOW())
            ON CONFLICT DO NOTHING;

            INSERT INTO friend_connections_cache (user_id, friend_id, created_at)
            VALUES ('{f['e_id']}', '{f['r_id']}', NOW())
            ON CONFLICT DO NOTHING;
            """
            run_psql(sql_fc)

    # 3. Nạp Posts & Likes
    print("3. Đang nạp danh sách bài viết & lượt tương tác like...")
    # Xoá các dữ liệu legacy với prefix cũ nếu có
    run_psql("DELETE FROM post_comments WHERE id LIKE 'c-%'; DELETE FROM post_likes WHERE post_id LIKE 'p-%'; DELETE FROM posts WHERE id LIKE 'p-%';")
    for p in POSTS:
        post_time = now - datetime.timedelta(minutes=p['minutes_ago'])
        time_str = post_time.strftime("%Y-%m-%d %H:%M:%S")
        media_json = json.dumps(p['media_urls']).replace("'", "''")
        content_escaped = p['content'].replace("'", "''")
        
        sql_post = f"""
        INSERT INTO posts (id, user_id, content, visibility, media_urls, deleted, is_edited, created_at, updated_at)
        VALUES ('{p['id']}', '{p['user_id']}', '{content_escaped}', '{p['visibility']}', '{media_json}'::jsonb, false, false, '{time_str}', '{time_str}')
        ON CONFLICT (id) DO UPDATE SET
            content = EXCLUDED.content,
            media_urls = EXCLUDED.media_urls;
        """
        run_psql(sql_post)

        # Thêm 4 likes từ các user khác cho mỗi bài viết
        other_users = [u['user_id'] for u in USERS if u['user_id'] != p['user_id']]
        for uid in other_users[:4]:
            sql_like = f"""
            INSERT INTO post_likes (post_id, user_id, created_at)
            VALUES ('{p['id']}', '{uid}', '{time_str}')
            ON CONFLICT DO NOTHING;
            """
            run_psql(sql_like)

    # 4. Nạp Comments & Nested Replies
    print("4. Đang nạp các luồng bình luận đa cấp...")
    for c in COMMENTS:
        c_time = now - datetime.timedelta(minutes=c['minutes_ago'])
        time_str = c_time.strftime("%Y-%m-%d %H:%M:%S")
        content_escaped = c['content'].replace("'", "''")
        parent_val = f"'{c['parent_id']}'" if c['parent_id'] else "NULL"

        sql_c = f"""
        INSERT INTO post_comments (id, post_id, user_id, content, parent_id, deleted, is_edited, created_at, updated_at)
        VALUES ('{c['id']}', '{c['post_id']}', '{c['user_id']}', '{content_escaped}', {parent_val}, false, false, '{time_str}', '{time_str}')
        ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content;
        """
        run_psql(sql_c)

    # 5. Nạp Notifications
    print("5. Đang nạp thông báo...")
    run_psql("DELETE FROM notifications;")
    for n in NOTIFICATIONS:
        n_time = now - datetime.timedelta(minutes=n['minutes_ago'])
        time_str = n_time.strftime("%Y-%m-%d %H:%M:%S")
        content_escaped = n['content'].replace("'", "''")

        sql_n = f"""
        INSERT INTO notifications (id, recipient_id, actor_id, actor_name, actor_avatar_url, action_type, target_id, content, is_read, deleted, created_at, updated_at)
        VALUES ('{n['id']}', '{n['recipient_id']}', '{n['actor_id']}', '{n['actor_name']}', '{n['actor_avatar_url']}', '{n['action_type']}', '{n['target_id']}', '{content_escaped}', {str(n['is_read']).lower()}, false, '{time_str}', '{time_str}')
        ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, is_read = EXCLUDED.is_read;
        """
        run_psql(sql_n)

    # 6. Đồng bộ sang Elasticsearch
    print("6. Đồng bộ chỉ mục sang Elasticsearch...")
    try:
        # Index users
        for u in USERS:
            doc = {
                "_class": "com.facebookmini.search.document.UserDocument",
                "id": u['user_id'],
                "userId": u['user_id'],
                "username": u['username'],
                "fullName": u['full_name'],
                "avatarUrl": u['avatar_url'],
                "isVerified": u.get('is_verified', False)
            }
            req = urllib.request.Request(
                f"{ES_URL}/users/_doc/{u['user_id']}",
                data=json.dumps(doc).encode('utf-8'),
                headers={'Content-Type': 'application/json'},
                method='PUT'
            )
            urllib.request.urlopen(req, timeout=5)

        # Index posts
        for p in POSTS:
            author = next(u for u in USERS if u['user_id'] == p['user_id'])
            post_time = now - datetime.timedelta(minutes=p['minutes_ago'])
            doc = {
                "_class": "com.facebookmini.search.document.PostDocument",
                "id": p['id'],
                "userId": p['user_id'],
                "authorName": author['full_name'],
                "content": p['content'],
                "visibility": p['visibility'],
                "mediaUrls": p['media_urls'],
                "createdAt": post_time.isoformat()
            }
            req = urllib.request.Request(
                f"{ES_URL}/posts/_doc/{p['id']}",
                data=json.dumps(doc).encode('utf-8'),
                headers={'Content-Type': 'application/json'},
                method='PUT'
            )
            urllib.request.urlopen(req, timeout=5)
        print("   ✅ Elasticsearch đồng bộ thành công!")
    except Exception as e:
        print(f"   ⚠️ Lỗi kết nối Elasticsearch ({ES_URL}): {e}")

    # 7. Xóa Redis Feed Cache để nạp bài mới tức thì
    print("7. Xóa sạch Redis cache feed...")
    try:
        subprocess.run(["docker", "exec", REDIS_CONTAINER, "redis-cli", "flushdb"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        print("   ✅ Redis cache đã được làm mới!")
    except Exception as e:
        print(f"   ⚠️ Lỗi dọn Redis cache: {e}")

    print("\n=== NẠP DỮ LIỆU MẪU HOÀN TẤT THÀNH CÔNG! ===")
    print("Tài khoản chính để test: kiettest / Password123!")

if __name__ == "__main__":
    main()
