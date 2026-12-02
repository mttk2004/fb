#!/usr/bin/env python3
"""
Facebook Mini - API-Driven Database Seeder
=========================================
Thiết kế theo mô hình Seeder hướng đối tượng (tương tự Laravel Seeder).
Toàn bộ dữ liệu được nạp 100% thông qua REST API Gateway, kích hoạt đầy đủ
chuỗi Event-Driven (Kafka, Outbox, Elasticsearch, Redis Caching) và tự động
sinh Snowflake 64-bit ID từ các Microservices thật.
"""

import sys
import os
import json
import time
import argparse
import subprocess
import urllib.request
import urllib.error
from typing import Dict, List, Any, Optional

# Mã màu ANSI cho Terminal đẹp mắt
class Colors:
    HEADER = '\033[95m'
    BLUE = '\033[94m'
    CYAN = '\033[96m'
    GREEN = '\033[92m'
    WARNING = '\033[93m'
    FAIL = '\033[91m'
    ENDC = '\033[0m'
    BOLD = '\033[1m'
    DIM = '\033[2m'


class BaseSeeder:
    """Lớp cơ sở cung cấp HTTP Client và các tiện ích Logging cho Seeder."""

    def __init__(self, gateway_url: str):
        self.gateway_url = gateway_url.rstrip('/')

    def log(self, message: str, color: str = Colors.ENDC, prefix: str = "🌱"):
        print(f"{color}{prefix} {message}{Colors.ENDC}")

    def success(self, message: str):
        self.log(message, Colors.GREEN, "✅")

    def info(self, message: str):
        self.log(message, Colors.CYAN, "👉")

    def warn(self, message: str):
        self.log(message, Colors.WARNING, "⚠️")

    def error(self, message: str):
        self.log(message, Colors.FAIL, "❌")

    def request(self, method: str, endpoint: str, data: Optional[Dict[str, Any]] = None,
                token: Optional[str] = None) -> Dict[str, Any]:
        """Thực hiện HTTP request tới API Gateway với retry và rate limit backoff."""
        url = f"{self.gateway_url}{endpoint}"
        payload = json.dumps(data).encode('utf-8') if data is not None else None
        headers = {'Content-Type': 'application/json'}
        if token:
            headers['Authorization'] = f"Bearer {token}"

        req = urllib.request.Request(url, data=payload, headers=headers, method=method)

        max_retries = 3
        for attempt in range(max_retries):
            try:
                with urllib.request.urlopen(req, timeout=15) as resp:
                    resp_body = resp.read().decode('utf-8')
                    return json.loads(resp_body) if resp_body else {}
            except urllib.error.HTTPError as e:
                err_body = e.read().decode('utf-8')
                try:
                    err_json = json.loads(err_body)
                except Exception:
                    err_json = {"raw": err_body}

                # Nếu gặp Rate limit (HTTP 429), chờ một chút rồi thử lại
                if e.code == 429 and attempt < max_retries - 1:
                    time.sleep(1.0)
                    continue

                return {"status_code": e.code, "error": True, "response": err_json}
            except Exception as e:
                if attempt < max_retries - 1:
                    time.sleep(1.0)
                    continue
                return {"error": True, "message": str(e)}

        return {"error": True, "message": "Max retries exceeded"}

    def get_otp_from_redis(self, email: str) -> Optional[str]:
        """Truy xuất mã OTP kích hoạt tài khoản từ Redis container."""
        try:
            cmd = ["docker", "exec", "fb_mini_redis", "redis-cli", "GET", f"auth:verify_email:{email}"]
            res = subprocess.check_output(cmd, stderr=subprocess.DEVNULL).decode().strip()
            return res if res and res != "nil" else None
        except Exception:
            return None


class UserSeeder(BaseSeeder):
    """Seeder khởi tạo tài khoản, kích hoạt OTP và cập nhật hồ sơ cá nhân."""

    USERS_DATA = [
        {
            "username": "kiettest",
            "email": "kiet@facebookmini.local",
            "password": "Password123!",
            "full_name": "Tuấn Kiệt (Developer)",
            "first_name": "Kiệt",
            "last_name": "Tuấn",
            "bio": "Fullstack Cloud Developer 🚀 Chuyên gia kiến trúc Microservices, Kafka Outbox & High-concurrency systems.",
            "dob": "2000-05-15",
            "gender": "MALE",
            "avatar_url": "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=300&q=80",
            "cover_url": "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80"
        },
        {
            "username": "johndoe",
            "email": "john.doe@facebookmini.local",
            "password": "Password123!",
            "full_name": "John Doe",
            "first_name": "John",
            "last_name": "Doe",
            "bio": "Software Architect @ TechCorp | Coffee Lover ☕ | Passionate about Distributed Systems & Go.",
            "dob": "1995-08-20",
            "gender": "MALE",
            "avatar_url": "https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&w=300&q=80",
            "cover_url": "https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=1200&q=80"
        },
        {
            "username": "alicesmith",
            "email": "alice.smith@facebookmini.local",
            "password": "Password123!",
            "full_name": "Alice Smith",
            "first_name": "Alice",
            "last_name": "Smith",
            "bio": "UI/UX Designer & Photographer 🎨 | Designing intuitive experiences that delight people every day.",
            "dob": "1998-03-12",
            "gender": "FEMALE",
            "avatar_url": "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=300&q=80",
            "cover_url": "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=80"
        },
        {
            "username": "bob_ross",
            "email": "bob_ross@facebookmini.local",
            "password": "Password123!",
            "full_name": "Bob Ross",
            "first_name": "Bob",
            "last_name": "Ross",
            "bio": "DevOps & SRE Engineer | Kubernetes, Docker, Prometheus & Grafana wizard. Keep calm and automate!",
            "dob": "1992-11-25",
            "gender": "MALE",
            "avatar_url": "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80",
            "cover_url": "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=1200&q=80"
        },
        {
            "username": "charlie_brown",
            "email": "charlie_brown@facebookmini.local",
            "password": "Password123!",
            "full_name": "Charlie Brown",
            "first_name": "Charlie",
            "last_name": "Brown",
            "bio": "Product Manager & Tech Enthusiast 📱 Thích đọc sách, bơi lội và xây dựng các sản phẩm số.",
            "dob": "1996-07-04",
            "gender": "MALE",
            "avatar_url": "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80",
            "cover_url": "https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1200&q=80"
        },
        {
            "username": "minh_tri",
            "email": "minhtri@facebookmini.local",
            "password": "Password123!",
            "full_name": "Nguyễn Minh Trí",
            "first_name": "Trí",
            "last_name": "Nguyễn Minh",
            "bio": "Frontend Engineer (React / TypeScript / TailwindCSS). Đam mê UI mượt mà, chuẩn Accessibility 60fps.",
            "dob": "1999-12-30",
            "gender": "MALE",
            "avatar_url": "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=300&q=80",
            "cover_url": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80"
        },
        {
            "username": "emma_watson",
            "email": "emma_watson@facebookmini.local",
            "password": "Password123!",
            "full_name": "Emma Watson",
            "first_name": "Emma",
            "last_name": "Watson",
            "bio": "Content Creator & Food Reviewer 🍜🍰 Khám phá mọi ngõ ngách ẩm thực Việt Nam.",
            "dob": "2001-09-18",
            "gender": "FEMALE",
            "avatar_url": "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=300&q=80",
            "cover_url": "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1200&q=80"
        },
        {
            "username": "david_beckham",
            "email": "david_beckham@facebookmini.local",
            "password": "Password123!",
            "full_name": "David Beckham",
            "first_name": "David",
            "last_name": "Beckham",
            "bio": "Thể thao, gym, bóng đá và phong cách sống lành mạnh. Never give up! ⚽️🔥",
            "dob": "1994-05-02",
            "gender": "MALE",
            "avatar_url": "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=300&q=80",
            "cover_url": "https://images.unsplash.com/photo-1508739773434-c26b3d09e071?auto=format&fit=crop&w=1200&q=80"
        },
        {
            "username": "sophia_taylor",
            "email": "sophia_taylor@facebookmini.local",
            "password": "Password123!",
            "full_name": "Sophia Taylor",
            "first_name": "Sophia",
            "last_name": "Taylor",
            "bio": "Mobile App Developer (Flutter & Swift) 📱 Yêu âm nhạc, du lịch và mèo 🐱",
            "dob": "1997-04-18",
            "gender": "FEMALE",
            "avatar_url": "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80",
            "cover_url": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80"
        }
    ]

    def run(self) -> Dict[str, Dict[str, Any]]:
        self.info("Bắt đầu nạp User qua API Gateway (Register, Verify OTP & Login)...")
        user_sessions: Dict[str, Dict[str, Any]] = {}

        for u in self.USERS_DATA:
            username = u["username"]
            email = u["email"]
            password = u["password"]

            # Thử đăng nhập trước (nếu user đã tồn tại)
            login_res = self.request("POST", "/api/v1/auth/login", {
                "username": username,
                "password": password
            })

            token = None
            user_id = None

            if not login_res.get("error") and "data" in login_res and "accessToken" in login_res["data"]:
                token = login_res["data"]["accessToken"]
                user_id = login_res["data"].get("user", {}).get("id")
            else:
                # Nếu chưa có tài khoản, tiến hành Đăng ký
                self.log(f"Đăng ký tài khoản: {username} ({email})...", Colors.DIM)
                reg_res = self.request("POST", "/api/v1/auth/register", {
                    "username": username,
                    "email": email,
                    "password": password,
                    "fullName": u["full_name"]
                })

                # Chờ Redis nhận OTP
                time.sleep(0.3)
                otp = self.get_otp_from_redis(email)
                if otp:
                    self.log(f"Kích hoạt OTP [{otp}] cho {email}...", Colors.DIM)
                    self.request("POST", "/api/v1/auth/verify-email", {
                        "email": email,
                        "otp": otp
                    })

                # Đăng nhập để lấy Token
                login_after = self.request("POST", "/api/v1/auth/login", {
                    "username": username,
                    "password": password
                })
                if not login_after.get("error") and "data" in login_after:
                    token = login_after["data"]["accessToken"]
                    user_id = login_after["data"].get("user", {}).get("id")

            if not token:
                self.error(f"Không thể lấy token cho user {username}")
                continue

            # Lấy thông tin user profile hiện tại để xác định chính xác user_id
            me_res = self.request("GET", "/api/v1/users/me", token=token)
            if not me_res.get("error") and "data" in me_res:
                user_id = me_res["data"].get("userId") or me_res["data"].get("id")

            # Cập nhật hồ sơ cá nhân qua PUT /api/v1/users/me
            self.request("PUT", "/api/v1/users/me", {
                "fullName": u["full_name"],
                "firstName": u["first_name"],
                "lastName": u["last_name"],
                "bio": u["bio"],
                "dob": u["dob"],
                "gender": u["gender"],
                "avatarUrl": u["avatar_url"],
                "coverUrl": u["cover_url"]
            }, token=token)

            user_sessions[username] = {
                "user_id": user_id,
                "username": username,
                "token": token,
                "full_name": u["full_name"],
                "data": u
            }
            self.success(f"Người dùng [{username}] đã sẵn sàng (ID: {user_id})")
            time.sleep(0.1)

        return user_sessions


class FriendshipSeeder(BaseSeeder):
    """Seeder thiết lập mạng lưới quan hệ bạn bè qua API."""

    FRIENDSHIPS = [
        # 1. kiettest đã kết bạn chính thức với johndoe, alicesmith, minh_tri, charlie_brown
        ("kiettest", "johndoe", True),
        ("kiettest", "alicesmith", True),
        ("kiettest", "minh_tri", True),
        ("kiettest", "charlie_brown", True),

        # 2. Lời mời kết bạn đang chờ kiettest duyệt:
        # bob_ross gửi lời mời tới kiettest; bob_ross kết bạn với johndoe & alicesmith => có 2 bạn chung với kiettest!
        ("bob_ross", "kiettest", False),
        ("bob_ross", "johndoe", True),
        ("bob_ross", "alicesmith", True),

        # emma_watson gửi lời mời tới kiettest; emma_watson kết bạn với minh_tri & charlie_brown => có 2 bạn chung với kiettest!
        ("emma_watson", "kiettest", False),
        ("emma_watson", "minh_tri", True),
        ("emma_watson", "charlie_brown", True),

        # 3. Gợi ý kết bạn cho kiettest (chưa gửi lời mời với kiettest):
        # david_beckham kết bạn với johndoe, alicesmith & charlie_brown => có 3 bạn chung với kiettest!
        ("david_beckham", "johndoe", True),
        ("david_beckham", "alicesmith", True),
        ("david_beckham", "charlie_brown", True),

        # sophia_taylor kết bạn với minh_tri => có 1 bạn chung với kiettest!
        ("sophia_taylor", "minh_tri", True),

        # 4. Mạng lưới kết nối chéo giữa các bạn bè của kiettest (để johndoe/alicesmith/minh_tri/charlie_brown đều có 3 bạn chung với kiettest)
        ("johndoe", "alicesmith", True),
        ("johndoe", "charlie_brown", True),
        ("johndoe", "minh_tri", True),
        ("alicesmith", "charlie_brown", True),
        ("alicesmith", "minh_tri", True),
        ("minh_tri", "charlie_brown", True),
    ]

    def run(self, user_sessions: Dict[str, Dict[str, Any]]):
        self.info("Bắt đầu kết nối mạng lưới bạn bè qua /api/v1/friends...")

        for requester_name, receiver_name, should_accept in self.FRIENDSHIPS:
            req_user = user_sessions.get(requester_name)
            rec_user = user_sessions.get(receiver_name)

            if not req_user or not rec_user:
                continue

            # 1. Gửi lời mời kết bạn: POST /api/v1/friends/requests/{receiverId}
            send_res = self.request(
                "POST",
                f"/api/v1/friends/requests/{rec_user['user_id']}",
                token=req_user["token"]
            )

            # 2. Nếu chấp nhận: POST /api/v1/friends/requests/{requesterId}/accept
            if should_accept:
                self.request(
                    "POST",
                    f"/api/v1/friends/requests/{req_user['user_id']}/accept",
                    token=rec_user["token"]
                )
                self.log(f"Bạn bè: [{requester_name}] 🤝 [{receiver_name}] (Đã kết nối)", Colors.DIM)
            else:
                self.log(f"Lời mời: [{requester_name}] ➡️ [{receiver_name}] (Đang chờ)", Colors.DIM)

            time.sleep(0.08)

        self.success("Đã hoàn tất thiết lập đồ thị quan hệ bạn bè!")


class PostSeeder(BaseSeeder):
    """Seeder đăng bài viết qua API (Hệ thống tự động sinh Snowflake ID cho Post)."""

    POSTS_DATA = [
        {
            "author": "johndoe",
            "content": "Vừa hoàn thiện xong cụm dịch vụ Microservices giao tiếp qua Apache Kafka và Event-Driven Architecture. Hệ thống phân tải cực kỳ mượt mà! Anh em nào thích trao đổi về Clean Architecture và Outbox Pattern thì giao lưu nhé 🚀💻",
            "visibility": "PUBLIC",
            "media_urls": [
                "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1000&q=80"
            ]
        },
        {
            "author": "alicesmith",
            "content": "Cuối tuần vi vu bán đảo Sơn Trà - Đà Nẵng. Không khí trong lành, biển xanh ngát tận chân trời 🌊🌅 Mọi người đã đi những bãi biển nào đẹp nhất miền Trung rồi?",
            "visibility": "PUBLIC",
            "media_urls": [
                "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1000&q=80",
                "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1000&q=80"
            ]
        },
        {
            "author": "minh_tri",
            "content": "Chuyến cắm trại ngắm dải ngân hà đêm qua tại đèo Hải Vân. Chụp được bầu trời đầy sao lung linh tuyệt đẹp! 🏕️✨",
            "visibility": "PUBLIC",
            "media_urls": [
                "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1000&q=80"
            ]
        },
        {
            "author": "charlie_brown",
            "content": "Góc làm việc mới decor lại xong với tông màu tối giản. Thêm một tách latte nóng là sẵn sàng cho buổi sprint planning sáng nay ☕️📚",
            "visibility": "PUBLIC",
            "media_urls": [
                "https://images.unsplash.com/photo-1505330622279-bf7d7fc918f4?auto=format&fit=crop&w=1000&q=80"
            ]
        },
        {
            "author": "emma_watson",
            "content": "Bánh xèo miền Tây giòn rụm cuốn rau rừng thơm nức mũi! Quán ruột hơn 10 năm tại bến Ninh Kiều, ai ghé Cần Thơ nhớ thử nha 😋🍲",
            "visibility": "PUBLIC",
            "media_urls": [
                "https://images.unsplash.com/photo-1555126634-323283e090fa?auto=format&fit=crop&w=1000&q=80"
            ]
        },
        {
            "author": "bob_ross",
            "content": "Hôm nay triển khai cụm Elasticsearch 8.x với Sharding và Replica tối ưu cho hàng triệu bản ghi tìm kiếm toàn văn. Độ trễ truy vấn giảm từ 180ms xuống chỉ còn 12ms. Quá mỹ mãn! ⚡️🔥",
            "visibility": "PUBLIC",
            "media_urls": []
        },
        {
            "author": "kiettest",
            "content": "Chào mừng mọi người đến với nền tảng mạng xã hội Facebook Mini! Ứng dụng đã kết nối trọn vẹn qua Spring Cloud Gateway, JWT Refresh Token Rotation, Snowflake ID, Kafka Outbox và MinIO Object Storage. Chúc anh em trải nghiệm vui vẻ! 🎉✨",
            "visibility": "PUBLIC",
            "media_urls": [
                "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1000&q=80"
            ]
        },
        {
            "author": "david_beckham",
            "content": "Hoàn thành cự ly chạy 10km sáng Chủ nhật với pace 4:45. Thể lực ngày càng cải thiện. Hãy duy trì thói quen tập luyện mỗi ngày nhé anh em! 🏃‍♂️💪",
            "visibility": "PUBLIC",
            "media_urls": []
        },
        {
            "author": "johndoe",
            "content": "Cuốn sách 'Designing Data-Intensive Applications' của Martin Kleppmann xứng đáng là kinh thánh cho bất kỳ kỹ sư backend nào muốn hiểu sâu về tính toàn vẹn và chịu lỗi trong hệ thống phân tán 📖",
            "visibility": "PUBLIC",
            "media_urls": []
        },
        {
            "author": "alicesmith",
            "content": "Bộ icon mới vẽ tay cho tính năng cảm xúc reaction trên Facebook Mini. Mọi người thích phong cách phẳng hiện đại (Flat Design) hay 3D Neumorphism hơn? 🎨",
            "visibility": "PUBLIC",
            "media_urls": [
                "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1000&q=80"
            ]
        },
        {
            "author": "sophia_taylor",
            "content": "Vừa deploy bản cập nhật ứng dụng mobile mới! Tối ưu Animation 120Hz mượt mà như bơ. Cuối tuần chill cùng ly trà sữa trân châu đường đen 🧋✨",
            "visibility": "PUBLIC",
            "media_urls": [
                "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=1000&q=80"
            ]
        }
    ]

    def run(self, user_sessions: Dict[str, Dict[str, Any]]) -> List[Dict[str, Any]]:
        self.info("Bắt đầu đăng bài viết qua /api/v1/posts (Tự sinh Snowflake ID)...")
        created_posts: List[Dict[str, Any]] = []

        for p in self.POSTS_DATA:
            author_session = user_sessions.get(p["author"])
            if not author_session:
                continue

            res = self.request("POST", "/api/v1/posts", {
                "content": p["content"],
                "visibility": p["visibility"],
                "mediaUrls": p["media_urls"]
            }, token=author_session["token"])

            if not res.get("error") and "data" in res:
                post_data = res["data"]
                post_id = post_data["id"]
                created_posts.append({
                    "id": post_id,
                    "author": p["author"],
                    "content": p["content"]
                })
                self.log(f"Bài viết mới: Snowflake ID [{post_id}] bởi @{p['author']}", Colors.DIM)
            else:
                self.warn(f"Không thể đăng bài cho @{p['author']}: {res}")

            time.sleep(0.1)

        self.success(f"Đã đăng {len(created_posts)} bài viết chuẩn Snowflake ID!")
        return created_posts


class CommentSeeder(BaseSeeder):
    """Seeder viết bình luận và phản hồi bình luận đa cấp (Tự sinh Snowflake ID cho Comment)."""

    def run(self, user_sessions: Dict[str, Dict[str, Any]], created_posts: List[Dict[str, Any]]):
        self.info("Bắt đầu nạp bình luận & phản hồi đa cấp qua /api/v1/posts/{id}/comments...")

        if not created_posts:
            self.warn("Chưa có bài viết nào để bình luận.")
            return

        all_usernames = list(user_sessions.keys())

        # Bình luận mẫu cho một số bài viết
        comment_samples = [
            ("Xịn quá anh ơi! Kiến trúc chuẩn chỉ thế này scale thoải mái luôn 🚀", "kiettest"),
            ("Nhất trí luôn! Tuần sau set kèo giao lưu cafe công nghệ nhé anh em ☕️", "minh_tri"),
            ("Đẹp mê ly luôn bạn ơi! Góc chụp ánh sáng tự nhiên quá đỉnh 📸", "charlie_brown"),
            ("Chúc mừng hoàn thành mục tiêu chạy! Pace 4:45 là quá đỉnh rồi đó 🏃‍♂️🔥", "david_beckham"),
            ("Bánh xèo nhìn thèm quá em ơi! Cho mình xin địa chỉ quán với nhé 😋", "alicesmith"),
            ("Vote phong cách Flat Design hiện đại nhé, nhìn sang và nhẹ nhàng!", "johndoe"),
        ]

        for i, post in enumerate(created_posts[:6]):
            post_id = post["id"]
            comment_text, commenter_name = comment_samples[i % len(comment_samples)]
            commenter = user_sessions.get(commenter_name) or list(user_sessions.values())[0]

            # 1. Bình luận gốc (Top-level comment)
            res = self.request("POST", f"/api/v1/posts/{post_id}/comments", {
                "content": comment_text,
                "parentId": None
            }, token=commenter["token"])

            if not res.get("error") and "data" in res:
                parent_comment_id = res["data"]["id"]
                self.log(f"Comment Snowflake ID [{parent_comment_id}] trên bài {post_id}", Colors.DIM)

                # 2. Phản hồi lồng 1 cấp (Reply comment) từ chính tác giả bài viết
                author = user_sessions.get(post["author"])
                if author:
                    reply_res = self.request("POST", f"/api/v1/posts/{post_id}/comments", {
                        "content": f"Cảm ơn @{commenter_name} nhé! Hẹn gặp bạn sớm nha ✨",
                        "parentId": parent_comment_id
                    }, token=author["token"])
                    if not reply_res.get("error") and "data" in reply_res:
                        reply_id = reply_res["data"]["id"]
                        self.log(f"  ↳ Reply Snowflake ID [{reply_id}] bởi @{post['author']}", Colors.DIM)

            time.sleep(0.08)

        self.success("Đã hoàn tất nạp các luồng bình luận chuẩn Snowflake ID!")


class LikeSeeder(BaseSeeder):
    """Seeder thả tim (Like) cho bài viết và bình luận qua API."""

    def run(self, user_sessions: Dict[str, Dict[str, Any]], created_posts: List[Dict[str, Any]]):
        self.info("Bắt đầu thả tim bài viết qua /api/v1/posts/{id}/likes...")

        for post in created_posts:
            post_id = post["id"]
            # Chọn 3-4 users khác thả tim
            likers = [u for uname, u in user_sessions.items() if uname != post["author"]][:4]
            for liker in likers:
                self.request("POST", f"/api/v1/posts/{post_id}/likes", token=liker["token"])
                time.sleep(0.05)

        self.success("Đã thả tim bài viết hoàn tất!")


class DatabaseSeeder:
    """Lớp điều phối tổng (Tương đương DatabaseSeeder trong Laravel)."""

    def __init__(self, gateway_url: str):
        self.gateway_url = gateway_url

    def clean_database(self):
        """Dọn sạch dữ liệu cũ trong Database, Redis và Elasticsearch để nạp mới tinh khôi."""
        print(f"{Colors.WARNING}🧹 Đang dọn dẹp dữ liệu cũ trong PostgreSQL, Redis & Elasticsearch...{Colors.ENDC}")
        clean_sql = """
        ALTER TABLE user_profiles_cache ADD COLUMN IF NOT EXISTS username VARCHAR(255);
        DELETE FROM post_likes;
        DELETE FROM comment_likes;
        DELETE FROM post_comments;
        DELETE FROM posts;
        DELETE FROM friend_connections_cache;
        DELETE FROM friendships;
        DELETE FROM notifications;
        DELETE FROM user_profiles_cache WHERE user_id ~ '^(.)\\1{7}-' OR user_id NOT IN (SELECT id FROM users);
        DELETE FROM user_profiles WHERE user_id ~ '^(.)\\1{7}-' OR user_id NOT IN (SELECT id FROM users);
        DELETE FROM users WHERE id ~ '^(.)\\1{7}-';
        DELETE FROM users WHERE email LIKE '%test_seeder%';
        INSERT INTO user_profiles_cache (user_id, username, display_name, avatar_url, is_verified, updated_at)
        SELECT u.id, u.username, COALESCE(p.full_name, u.username), p.avatar_url, COALESCE(p.is_verified, false), NOW()
        FROM users u
        LEFT JOIN user_profiles p ON p.user_id = u.id
        ON CONFLICT (user_id) DO UPDATE SET 
            username = EXCLUDED.username,
            display_name = EXCLUDED.display_name, 
            avatar_url = EXCLUDED.avatar_url,
            is_verified = EXCLUDED.is_verified;
        """
        try:
            pg_user = os.environ.get("POSTGRES_USER", "kiet")
            pg_db = os.environ.get("POSTGRES_DB", "facebook_mini_db")
            subprocess.run(["docker", "exec", "fb_mini_postgres", "psql", "-U", pg_user, "-d", pg_db, "-c", clean_sql],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
            # Xoá cache Redis
            subprocess.run(["docker", "exec", "fb_mini_redis", "redis-cli", "FLUSHALL"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
            # Xoá index cũ trong Elasticsearch
            try:
                del_req = urllib.request.Request("http://localhost:9200/posts", method="DELETE")
                urllib.request.urlopen(del_req, timeout=5)
            except Exception:
                pass
            print(f"{Colors.GREEN}✅ Database, Redis & Elasticsearch đã được làm sạch hoàn toàn!{Colors.ENDC}")
        except Exception as e:
            print(f"{Colors.FAIL}Không thể dọn dẹp database: {e}{Colors.ENDC}")

    def call(self, clean: bool = False):
        start_time = time.time()
        print(f"\n{Colors.BOLD}{Colors.HEADER}========================================================{Colors.ENDC}")
        print(f"{Colors.BOLD}{Colors.HEADER}   Facebook Mini - API-Driven Database Seeder (Laravel style){Colors.ENDC}")
        print(f"{Colors.BOLD}{Colors.HEADER}========================================================{Colors.ENDC}\n")

        if clean:
            self.clean_database()

        # 1. Chạy UserSeeder
        user_seeder = UserSeeder(self.gateway_url)
        user_sessions = user_seeder.run()

        # 2. Chạy FriendshipSeeder
        friendship_seeder = FriendshipSeeder(self.gateway_url)
        friendship_seeder.run(user_sessions)

        # 3. Chạy PostSeeder (Snowflake ID)
        post_seeder = PostSeeder(self.gateway_url)
        created_posts = post_seeder.run(user_sessions)

        # 4. Chạy CommentSeeder (Snowflake ID)
        comment_seeder = CommentSeeder(self.gateway_url)
        comment_seeder.run(user_sessions, created_posts)

        # 5. Chạy LikeSeeder
        like_seeder = LikeSeeder(self.gateway_url)
        like_seeder.run(user_sessions, created_posts)

        elapsed = round(time.time() - start_time, 2)
        print(f"\n{Colors.BOLD}{Colors.GREEN}========================================================{Colors.ENDC}")
        print(f"{Colors.BOLD}{Colors.GREEN}🎉 SEED DỮ LIỆU QUA API HOÀN TẤT THÀNH CÔNG trong {elapsed}s!{Colors.ENDC}")
        print(f"{Colors.BOLD}👉 Tài khoản chính để test:{Colors.CYAN} kiettest / Password123!{Colors.ENDC}")
        print(f"{Colors.BOLD}👉 Đăng nhập tại:{Colors.CYAN} http://localhost:3000{Colors.ENDC}")
        print(f"{Colors.BOLD}{Colors.GREEN}========================================================{Colors.ENDC}\n")


def main():
    parser = argparse.ArgumentParser(description="Facebook Mini API-Driven Database Seeder")
    parser.add_argument("--gateway", default="http://localhost:8080", help="Địa chỉ API Gateway (mặc định: http://localhost:8080)")
    parser.add_argument("--clean", action="store_true", help="Xoá sạch posts, comments, likes, friendships cũ trước khi seed")
    args = parser.parse_args()

    seeder = DatabaseSeeder(args.gateway)
    seeder.call(clean=args.clean)


if __name__ == "__main__":
    main()
