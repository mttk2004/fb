#!/usr/bin/env python3
"""
Orbi — Clean, Atomic, Self-Verifying Database Seeder
=====================================================
Single Source of Truth cho toàn bộ dữ liệu mẫu trên PostgreSQL,
Elasticsearch và Redis.

Tính năng nổi bật:
  - Dọn sạch triệt để dữ liệu cũ (bảo toàn 100% flyway_schema_history_*).
  - Bảo toàn / khởi tạo lại tài khoản Quản trị viên hệ thống (admin / Admin@123456)
    và KHÔNG đưa admin vào user_profiles_cache / friendships / ES users.
  - 26 tài khoản người dùng (20 tài khoản tên Việt + 6 người nổi tiếng toàn cầu tích xanh),
    tổng cộng 12 tài khoản có tích xanh kèm payment_orders (SUCCESS, 50.000 VNĐ) khớp 1-1.
  - Đồ thị bạn bè kiểm chứng toán học tuyệt đối: 0 self-loop, 0 trùng cạnh,
    0 cạnh ngược, friend_connections_cache = đúng 2 * số cạnh ACCEPTED.
  - 42 bài viết (PUBLIC, FRIENDS_ONLY, PRIVATE) & 114 bình luận (gốc + reply 1 cấp)
    với Snowflake 64-bit ID thật đồng bộ chặt với mốc thời gian lịch sử (3 phút → 1 năm trước).
  - Tự động chạy bộ kiểm tra toàn vẹn (Pre-flight Python + PostgreSQL SQL + Elasticsearch
    + Live REST API qua API Gateway cho mọi cặp bạn chung!).

Cách dùng:
  python3 backend/scripts/seed_data.py --clean
  python3 backend/scripts/seed_data.py --clean --gateway http://localhost:8080
  python3 backend/scripts/seed_data.py --verify-only
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid
from collections import defaultdict
from typing import Any, Dict, Iterable, List, Optional, Set, Tuple

# Đảm bảo hiển thị tiếng Việt & emoji không lỗi UnicodeEncodeError trên Windows Console
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")


def _load_dotenv_if_present(env_path: str) -> None:
    """Tự động nạp backend/.env (không ghi đè biến đã export sẵn trong shell)."""
    if not os.path.isfile(env_path):
        return
    with open(env_path, "r", encoding="utf-8") as fh:
        for raw_line in fh:
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip()
            if len(val) >= 2 and val[0] == val[-1] and val[0] in ('"', "'"):
                val = val[1:-1]
            if key and key not in os.environ:
                os.environ[key] = val


_load_dotenv_if_present(
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".env"))
)

# ==============================================================================
# CẤU HÌNH MẶC ĐỊNH
# ==============================================================================
PG_USER = os.getenv("POSTGRES_USER", "kiet")
PG_DB = os.getenv("POSTGRES_DB", "orbi_db")
PG_CONTAINER = os.getenv("PG_CONTAINER", "orbi_postgres")
REDIS_CONTAINER = os.getenv("REDIS_CONTAINER", "orbi_redis")
REDIS_PASSWORD = os.getenv("REDIS_PASSWORD", "")
ES_URL = os.getenv("ELASTICSEARCH_URL", "http://localhost:9200").rstrip("/")
DEFAULT_GATEWAY_URL = os.getenv("GATEWAY_URL", "http://localhost:8080").rstrip("/")

# BCrypt hashes đã xác thực trực tiếp với auth-service (Spring Security)
# Password123!
USER_PASSWORD_HASH = "$2a$10$1Hftf35IZQH.lyrmy5wr5eJC36ndkwyal0jFzWkwcFg5OpOJZty5C"
# Admin@123456
ADMIN_PASSWORD_HASH = "$2a$10$lKQo3UVtIGyj33V7H3FBtOrkMb4fr75RTUV2JW6d3x4uzNRj.eWoi"

# Snowflake epoch khớp 100% với com.orbi.common.snowflake.SnowflakeIdGenerator
SNOWFLAKE_EPOCH_MS = 1704067200000  # 2024-01-01T00:00:00Z
SNOWFLAKE_DATACENTER_ID = 1
SNOWFLAKE_WORKER_ID = 1

ORBI_UUID_NS = uuid.UUID("7f3b9a2e-4c11-4d88-9b70-0b1f5e2c9001")

# Suffix thông báo khớp 100% với NotificationMessageConstants.java
SUFFIX_LIKE = "vừa thích bài viết của bạn"
SUFFIX_LIKE_COMMENT = "vừa thích bình luận của bạn"
SUFFIX_COMMENT = "vừa bình luận bài viết của bạn"
SUFFIX_REPLY_COMMENT = "vừa trả lời bình luận của bạn"
SUFFIX_FRIEND_REQUEST = "đã gửi cho bạn một lời mời kết bạn"
SUFFIX_FRIEND_ACCEPTED = "đã chấp nhận lời mời kết bạn của bạn"


class Colors:
    HEADER = "\033[95m"
    CYAN = "\033[96m"
    GREEN = "\033[92m"
    WARNING = "\033[93m"
    FAIL = "\033[91m"
    BOLD = "\033[1m"
    DIM = "\033[2m"
    END = "\033[0m"


def log_info(msg: str) -> None:
    print(f"{Colors.CYAN}👉 {msg}{Colors.END}")


def log_ok(msg: str) -> None:
    print(f"{Colors.GREEN}✅ {msg}{Colors.END}")


def log_warn(msg: str) -> None:
    print(f"{Colors.WARNING}⚠️  {msg}{Colors.END}")


def log_err(msg: str) -> None:
    print(f"{Colors.FAIL}❌ {msg}{Colors.END}")


def deterministic_uuid(kind: str, key: str) -> str:
    return str(uuid.uuid5(ORBI_UUID_NS, f"orbi:{kind}:{key}"))


class HistoricalSnowflake:
    """Sinh Snowflake 64-bit ID khớp tuyệt đối với timestamp lịch sử."""

    def __init__(self) -> None:
        self._seq_by_ms: Dict[int, int] = defaultdict(int)
        self._used: Set[int] = set()

    def for_instant(self, when: dt.datetime) -> str:
        when_utc = when.astimezone(dt.timezone.utc)
        ts_ms = int(when_utc.timestamp() * 1000)
        if ts_ms <= SNOWFLAKE_EPOCH_MS:
            raise ValueError(f"Timestamp {when_utc.isoformat()} phải sau epoch 2024-01-01T00:00:00Z")
        seq = self._seq_by_ms[ts_ms]
        while seq < 4096:
            sf = (
                ((ts_ms - SNOWFLAKE_EPOCH_MS) << 22)
                | (SNOWFLAKE_DATACENTER_ID << 17)
                | (SNOWFLAKE_WORKER_ID << 12)
                | seq
            )
            seq += 1
            if sf not in self._used:
                self._seq_by_ms[ts_ms] = seq
                self._used.add(sf)
                return str(sf)
        raise RuntimeError(f"Quá 4096 ID trong cùng millisecond {ts_ms}")


def sql_str(val: Optional[str]) -> str:
    if val is None:
        return "NULL"
    return "'" + val.replace("'", "''") + "'"


def sql_bool(val: bool) -> str:
    return "true" if val else "false"


def sql_ts_naive(when: Optional[dt.datetime]) -> str:
    if when is None:
        return "NULL"
    u = when.astimezone(dt.timezone.utc)
    return "'" + u.strftime("%Y-%m-%d %H:%M:%S.%f") + "'"


def sql_ts_tz(when: Optional[dt.datetime]) -> str:
    if when is None:
        return "NULL"
    u = when.astimezone(dt.timezone.utc)
    return "'" + u.strftime("%Y-%m-%d %H:%M:%S.%f+00") + "'"


def iso_utc_ms(when: dt.datetime) -> str:
    u = when.astimezone(dt.timezone.utc)
    return u.strftime("%Y-%m-%dT%H:%M:%S.") + f"{u.microsecond // 1000:03d}Z"


def build_conversation_id(u1: str, u2: str) -> str:
    return f"{u1}_{u2}" if u1 < u2 else f"{u2}_{u1}"


# ==============================================================================
# KHO ẢNH UNSPLASH ỔN ĐỊNH (ĐÃ CHỌN LỌC RÕ NÉT)
# ==============================================================================
IMG = {
    "code_screen": "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1080&q=80",
    "laptop_dev": "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1080&q=80",
    "minimal_desk": "https://images.unsplash.com/photo-1505330622279-bf7d7fc918f4?auto=format&fit=crop&w=1080&q=80",
    "server_cyber": "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=1080&q=80",
    "circuit_board": "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1080&q=80",
    "earth_space": "https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1080&q=80",
    "abstract_3d": "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1080&q=80",
    "gradient_art": "https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=1080&q=80",
    "beach_blue": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1080&q=80",
    "starry_peak": "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1080&q=80",
    "misty_forest": "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1080&q=80",
    "sun_valley": "https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1080&q=80",
    "sunset_horizon": "https://images.unsplash.com/photo-1508739773434-c26b3d09e071?auto=format&fit=crop&w=1080&q=80",
    "ramen_food": "https://images.unsplash.com/photo-1555126634-323283e090fa?auto=format&fit=crop&w=1080&q=80",
    "coffee_latte": "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=1080&q=80",
    "coffee_pour": "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1080&q=80",
    "camera_photo": "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1080&q=80",
    "concert_stage": "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1080&q=80",
    "guitar_music": "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1080&q=80",
    "stadium_ball": "https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1080&q=80",
    "soccer_pitch": "https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1080&q=80",
    "running_track": "https://images.unsplash.com/photo-1476480862126-209bfaa8edc8?auto=format&fit=crop&w=1080&q=80",
    "books_warm": "https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=1080&q=80",
    "interior_warm": "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1080&q=80",
    "rocket_launch": "https://images.unsplash.com/photo-1517976487492-5750f3195933?auto=format&fit=crop&w=1080&q=80",
    "street_asia": "https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=1080&q=80",
    "fashion_paris": "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1080&q=80",
    "pho_bowl": "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1080&q=80",
    "ui_sketch": "https://images.unsplash.com/photo-1586717791821-3f44a563fa4c?auto=format&fit=crop&w=1080&q=80",
    "team_office": "https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1080&q=80",
}


# ==============================================================================
# 1. DANH SÁCH 26 NGƯỜI DÙNG (20 TÊN VIỆT + 6 NGƯỜI NỔI TIẾNG TOÀN CẦU TÍCH XANH)
#    (Chưa tính admin-system-id / ROLE_ADMIN được khởi tạo riêng biệt)
# ==============================================================================
USERS_SPEC: List[Dict[str, Any]] = [
    # --- 20 TÀI KHOẢN VIỆT NAM ---
    {
        "username": "kiettest",
        "email": "kiettest@orbi.local",
        "full_name": "Nguyễn Tuấn Kiệt",
        "first_name": "Kiệt",
        "last_name": "Nguyễn Tuấn",
        "bio": "Fullstack Engineer xây dựng Orbi. Yêu thích Spring Boot, Kafka Outbox, React và cà phê sữa đá Sài Gòn.",
        "dob": "2002-05-15",
        "gender": "MALE",
        "is_verified": False,  # Giữ False để người dùng có thể test luồng Đăng ký Tích Xanh
        "avatar_url": "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["abstract_3d"],
        "joined_days_ago": 520,
    },
    {
        "username": "minh_tri",
        "email": "minh.tri@orbi.local",
        "full_name": "Trần Minh Trí",
        "first_name": "Trí",
        "last_name": "Trần Minh",
        "bio": "Frontend Engineer (React / TypeScript / TailwindCSS) tại TP.HCM. Đam mê thiết kế giao diện tinh gọn 60fps.",
        "dob": "1999-11-20",
        "gender": "MALE",
        "is_verified": False,
        "avatar_url": "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["minimal_desk"],
        "joined_days_ago": 505,
    },
    {
        "username": "linh_dan",
        "email": "linh.dan@orbi.local",
        "full_name": "Lê Ngọc Linh Đan",
        "first_name": "Linh Đan",
        "last_name": "Lê Ngọc",
        "bio": "Product Designer tại Đà Nẵng. Tin rằng sản phẩm tốt là sản phẩm ấm áp, rõ ràng và tôn trọng người dùng.",
        "dob": "1998-03-14",
        "gender": "FEMALE",
        "is_verified": True,
        "verified_days_ago": 180,
        "avatar_url": "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["beach_blue"],
        "joined_days_ago": 498,
    },
    {
        "username": "hoang_nam",
        "email": "hoang.nam@orbi.local",
        "full_name": "Phạm Hoàng Nam",
        "first_name": "Nam",
        "last_name": "Phạm Hoàng",
        "bio": "Backend Architect tại Hà Nội. Java 21, PostgreSQL, Redis, Elasticsearch & Distributed Systems.",
        "dob": "1994-08-09",
        "gender": "MALE",
        "is_verified": True,
        "verified_days_ago": 240,
        "avatar_url": "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["server_cyber"],
        "joined_days_ago": 510,
    },
    {
        "username": "thu_ha",
        "email": "thu.ha@orbi.local",
        "full_name": "Vũ Thị Thu Hà",
        "first_name": "Thu Hà",
        "last_name": "Vũ Thị",
        "bio": "Food Blogger & Content Creator. Đi khắp 3 miền tìm quán ngon núp hẻm và ghi lại hương vị Việt.",
        "dob": "2000-09-22",
        "gender": "FEMALE",
        "is_verified": True,
        "verified_days_ago": 120,
        "avatar_url": "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["pho_bowl"],
        "joined_days_ago": 490,
    },
    {
        "username": "quoc_bao",
        "email": "quoc.bao@orbi.local",
        "full_name": "Đặng Quốc Bảo",
        "first_name": "Bảo",
        "last_name": "Đặng Quốc",
        "bio": "DevOps & SRE Engineer. Docker, Kubernetes, Linux và cà phê đen không đường mỗi sáng.",
        "dob": "1995-12-03",
        "gender": "MALE",
        "is_verified": False,
        "avatar_url": "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["circuit_board"],
        "joined_days_ago": 485,
    },
    {
        "username": "ngoc_anh",
        "email": "ngoc.anh@orbi.local",
        "full_name": "Bùi Ngọc Ánh",
        "first_name": "Ngọc Ánh",
        "last_name": "Bùi",
        "bio": "Nhiếp ảnh gia tự do tại Hội An. Chụp film 35mm, ánh sáng hoàng hôn và những câu chuyện đời thường.",
        "dob": "1997-06-18",
        "gender": "FEMALE",
        "is_verified": True,
        "verified_days_ago": 95,
        "avatar_url": "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["street_asia"],
        "joined_days_ago": 480,
    },
    {
        "username": "duc_anh",
        "email": "duc.anh@orbi.local",
        "full_name": "Hoàng Đức Anh",
        "first_name": "Đức Anh",
        "last_name": "Hoàng",
        "bio": "Mobile Developer (Swift & Flutter) ở Đà Nẵng. Cuối tuần leo bán đảo Sơn Trà và ngắm biển.",
        "dob": "1998-01-27",
        "gender": "MALE",
        "is_verified": False,
        "avatar_url": "https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["sunset_horizon"],
        "joined_days_ago": 470,
    },
    {
        "username": "thao_vy",
        "email": "thao.vy@orbi.local",
        "full_name": "Đỗ Thảo Vy",
        "first_name": "Thảo Vy",
        "last_name": "Đỗ",
        "bio": "Product Manager tại Sài Gòn. Ghi chú về sản phẩm số, thói quen đọc sách và tối giản cuộc sống.",
        "dob": "1996-04-11",
        "gender": "FEMALE",
        "is_verified": False,
        "avatar_url": "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["interior_warm"],
        "joined_days_ago": 468,
    },
    {
        "username": "gia_huy",
        "email": "gia.huy@orbi.local",
        "full_name": "Ngô Gia Huy",
        "first_name": "Gia Huy",
        "last_name": "Ngô",
        "bio": "Sinh viên năm cuối KHMT Bách Khoa TP.HCM. Đang làm khóa luận về hệ thống phân tán và AI.",
        "dob": "2003-10-05",
        "gender": "MALE",
        "is_verified": False,
        "avatar_url": "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["laptop_dev"],
        "joined_days_ago": 462,
    },
    {
        "username": "khanh_linh",
        "email": "khanh.linh@orbi.local",
        "full_name": "Dương Khánh Linh",
        "first_name": "Khánh Linh",
        "last_name": "Dương",
        "bio": "Barista & chủ tiệm cà phê nhỏ giữa rừng thông Đà Lạt. Pour-over Arabica Cầu Đất mỗi sớm mai.",
        "dob": "1999-07-19",
        "gender": "FEMALE",
        "is_verified": False,
        "avatar_url": "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["coffee_pour"],
        "joined_days_ago": 460,
    },
    {
        "username": "trung_kien",
        "email": "trung.kien@orbi.local",
        "full_name": "Lý Trung Kiên",
        "first_name": "Trung Kiên",
        "last_name": "Lý",
        "bio": "AI / Machine Learning Engineer tại Hà Nội. Nghiên cứu NLP tiếng Việt và tối ưu inference LLM.",
        "dob": "1995-02-14",
        "gender": "MALE",
        "is_verified": True,
        "verified_days_ago": 60,
        "avatar_url": "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["earth_space"],
        "joined_days_ago": 455,
    },
    {
        "username": "phuong_thao",
        "email": "phuong.thao@orbi.local",
        "full_name": "Trịnh Phương Thảo",
        "first_name": "Phương Thảo",
        "last_name": "Trịnh",
        "bio": "Travel Blogger sống tại Nha Trang. Đã đặt chân tới 48/63 tỉnh thành Việt Nam.",
        "dob": "2000-03-30",
        "gender": "FEMALE",
        "is_verified": False,
        "avatar_url": "https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["sun_valley"],
        "joined_days_ago": 450,
    },
    {
        "username": "anh_tuan",
        "email": "anh.tuan@orbi.local",
        "full_name": "Võ Anh Tuấn",
        "first_name": "Anh Tuấn",
        "last_name": "Võ",
        "bio": "Runner marathon & HLV thể hình tại Cần Thơ. Hoàn thành 4 cự ly 42km, mục tiêu sub 3:20 năm nay.",
        "dob": "1993-09-08",
        "gender": "MALE",
        "is_verified": False,
        "avatar_url": "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["running_track"],
        "joined_days_ago": 448,
    },
    {
        "username": "mai_phuong",
        "email": "mai.phuong@orbi.local",
        "full_name": "Phan Mai Phương",
        "first_name": "Mai Phương",
        "last_name": "Phan",
        "bio": "Biên tập viên xuất bản tại Huế. Yêu văn học, trà sen và những chiều mưa bên sông Hương.",
        "dob": "1997-11-12",
        "gender": "FEMALE",
        "is_verified": False,
        "avatar_url": "https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["books_warm"],
        "joined_days_ago": 445,
    },
    {
        "username": "nhat_minh",
        "email": "nhat.minh@orbi.local",
        "full_name": "Tạ Nhật Minh",
        "first_name": "Nhật Minh",
        "last_name": "Tạ",
        "bio": "Indie Game Developer (Godot & Unity). Đang tự phát triển tựa game pixel lấy bối cảnh phố cổ.",
        "dob": "2001-06-25",
        "gender": "MALE",
        "is_verified": False,
        "avatar_url": "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["gradient_art"],
        "joined_days_ago": 440,
    },
    {
        "username": "thanh_truc",
        "email": "thanh.truc@orbi.local",
        "full_name": "Hồ Thanh Trúc",
        "first_name": "Thanh Trúc",
        "last_name": "Hồ",
        "bio": "Kiến trúc sư nội thất phong cách Japandi & Wabi-sabi tại TP.HCM. Đam mê ánh sáng tự nhiên và gỗ sồi.",
        "dob": "1996-08-17",
        "gender": "FEMALE",
        "is_verified": False,
        "avatar_url": "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["interior_warm"],
        "joined_days_ago": 438,
    },
    {
        "username": "quang_vinh",
        "email": "quang.vinh@orbi.local",
        "full_name": "Đinh Quang Vinh",
        "first_name": "Quang Vinh",
        "last_name": "Đinh",
        "bio": "Nhạc sĩ Indie & Acoustic Guitarist. Sáng tác từ những chuyến đi dài qua cao nguyên lộng gió.",
        "dob": "1995-05-04",
        "gender": "MALE",
        "is_verified": True,
        "verified_days_ago": 140,
        "avatar_url": "https://images.unsplash.com/photo-1504257432389-52343af06ae3?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["guitar_music"],
        "joined_days_ago": 435,
    },
    {
        "username": "bao_ngoc",
        "email": "bao.ngoc@orbi.local",
        "full_name": "Lương Bảo Ngọc",
        "first_name": "Bảo Ngọc",
        "last_name": "Lương",
        "bio": "Data Analyst tại TP.HCM. SQL, Python và kể chuyện bằng dữ liệu trực quan. Yêu mèo và matcha.",
        "dob": "2001-01-09",
        "gender": "FEMALE",
        "is_verified": False,
        "avatar_url": "https://images.unsplash.com/photo-1514315384763-ba401779410f?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["coffee_latte"],
        "joined_days_ago": 430,
    },
    {
        "username": "van_hung",
        "email": "van.hung@orbi.local",
        "full_name": "Nguyễn Văn Hùng",
        "first_name": "Văn Hùng",
        "last_name": "Nguyễn",
        "bio": "Security Engineer & Pentester tại Hà Nội. Bảo mật ứng dụng web, OWASP, CTF và Zero-Trust.",
        "dob": "1992-12-21",
        "gender": "MALE",
        "is_verified": False,
        "avatar_url": "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["server_cyber"],
        "joined_days_ago": 428,
    },

    # --- 6 NGƯỜI NỔI TIẾNG TOÀN CẦU (TẤT CẢ ĐỀU CÓ TÍCH XANH) ---
    {
        "username": "cristiano",
        "email": "cristiano@orbi.local",
        "full_name": "Cristiano Ronaldo",
        "first_name": "Cristiano",
        "last_name": "Ronaldo",
        "bio": "Official Orbi profile. Footballer, father & entrepreneur. Hard work beats talent. SIUUU!",
        "dob": "1985-02-05",
        "gender": "MALE",
        "is_verified": True,
        "verified_days_ago": 390,
        "avatar_url": "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["stadium_ball"],
        "joined_days_ago": 515,
    },
    {
        "username": "leomessi",
        "email": "leomessi@orbi.local",
        "full_name": "Lionel Messi",
        "first_name": "Lionel",
        "last_name": "Messi",
        "bio": "World Champion. Inter Miami & Selección Argentina. Familia y fútbol siempre.",
        "dob": "1987-06-24",
        "gender": "MALE",
        "is_verified": True,
        "verified_days_ago": 385,
        "avatar_url": "https://images.unsplash.com/photo-1547425260-76bcadfb4f2c?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["soccer_pitch"],
        "joined_days_ago": 512,
    },
    {
        "username": "taylorswift",
        "email": "taylorswift@orbi.local",
        "full_name": "Taylor Swift",
        "first_name": "Taylor",
        "last_name": "Swift",
        "bio": "Singer-songwriter. Telling stories through melodies, late-night notes, and stadium lights.",
        "dob": "1989-12-13",
        "gender": "FEMALE",
        "is_verified": True,
        "verified_days_ago": 370,
        "avatar_url": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["concert_stage"],
        "joined_days_ago": 508,
    },
    {
        "username": "elonmusk",
        "email": "elonmusk@orbi.local",
        "full_name": "Elon Musk",
        "first_name": "Elon",
        "last_name": "Musk",
        "bio": "Engineering rockets, EVs, and open curiosity. Making life multiplanetary.",
        "dob": "1971-06-28",
        "gender": "MALE",
        "is_verified": True,
        "verified_days_ago": 365,
        "avatar_url": "https://images.unsplash.com/photo-1566492031773-4f4e44671857?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["rocket_launch"],
        "joined_days_ago": 506,
    },
    {
        "username": "emmawatson",
        "email": "emmawatson@orbi.local",
        "full_name": "Emma Watson",
        "first_name": "Emma",
        "last_name": "Watson",
        "bio": "Actor, book club curator & sustainability advocate. Always carrying a notebook and a novel.",
        "dob": "1990-04-15",
        "gender": "FEMALE",
        "is_verified": True,
        "verified_days_ago": 340,
        "avatar_url": "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["books_warm"],
        "joined_days_ago": 500,
    },
    {
        "username": "jennierubyjane",
        "email": "jennie@orbi.local",
        "full_name": "Jennie Kim",
        "first_name": "Jennie",
        "last_name": "Kim",
        "bio": "Artist, creative director & founder. Music, film photography, matcha, and travel journals.",
        "dob": "1996-01-16",
        "gender": "FEMALE",
        "is_verified": True,
        "verified_days_ago": 310,
        "avatar_url": "https://images.unsplash.com/photo-1502685104226-ee32379fefbe?auto=format&fit=crop&w=300&q=80",
        "cover_url": IMG["fashion_paris"],
        "joined_days_ago": 495,
    },
]


# ==============================================================================
# 2. ĐỒ THỊ QUAN HỆ BẠN BÈ (KIỂM CHỨNG TOÁN HỌC 100% KHÔNG TRÙNG / NGƯỢC / TỰ NỐI)
#    Tuple: (requester, receiver, status, days_ago)
# ==============================================================================
FRIENDSHIPS_SPEC: List[Tuple[str, str, str, float]] = [
    # --- A. 10 BẠN BÈ CHÍNH THỨC CỦA kiettest ---
    ("kiettest", "minh_tri", "ACCEPTED", 410),
    ("kiettest", "linh_dan", "ACCEPTED", 390),
    ("kiettest", "hoang_nam", "ACCEPTED", 360),
    ("kiettest", "thu_ha", "ACCEPTED", 310),
    ("kiettest", "quoc_bao", "ACCEPTED", 280),
    ("kiettest", "ngoc_anh", "ACCEPTED", 220),
    ("kiettest", "thao_vy", "ACCEPTED", 170),
    ("kiettest", "khanh_linh", "ACCEPTED", 95),
    ("kiettest", "cristiano", "ACCEPTED", 45),
    ("kiettest", "taylorswift", "ACCEPTED", 18),

    # --- B. 4 LỜI MỜI KẾT BẠN ĐANG CHỜ kiettest DUYỆT (PENDING incoming) ---
    ("duc_anh", "kiettest", "PENDING", 0.25),      # 6 giờ trước
    ("trung_kien", "kiettest", "PENDING", 1.5),    # 1 ngày trước
    ("phuong_thao", "kiettest", "PENDING", 3.2),   # 3 ngày trước
    ("elonmusk", "kiettest", "PENDING", 6.0),      # 6 ngày trước

    # --- C. 2 LỜI MỜI kiettest ĐÃ GỬI ĐI (PENDING outgoing) ---
    ("kiettest", "quang_vinh", "PENDING", 2.0),
    ("kiettest", "leomessi", "PENDING", 4.5),

    # --- D. KẾT NỐI CHÉO GIỮA 10 BẠN BÈ CỦA kiettest ---
    # Nhóm Công nghệ (minh_tri, linh_dan, hoang_nam, quoc_bao, thao_vy)
    ("minh_tri", "linh_dan", "ACCEPTED", 380),
    ("minh_tri", "hoang_nam", "ACCEPTED", 350),
    ("minh_tri", "quoc_bao", "ACCEPTED", 300),
    ("minh_tri", "thao_vy", "ACCEPTED", 260),
    ("linh_dan", "hoang_nam", "ACCEPTED", 340),
    ("linh_dan", "thao_vy", "ACCEPTED", 250),
    ("linh_dan", "ngoc_anh", "ACCEPTED", 240),
    ("linh_dan", "khanh_linh", "ACCEPTED", 160),
    ("hoang_nam", "quoc_bao", "ACCEPTED", 320),
    ("hoang_nam", "thao_vy", "ACCEPTED", 210),
    ("thu_ha", "ngoc_anh", "ACCEPTED", 200),
    ("thu_ha", "khanh_linh", "ACCEPTED", 150),
    ("thu_ha", "linh_dan", "ACCEPTED", 190),
    ("ngoc_anh", "khanh_linh", "ACCEPTED", 145),
    ("quoc_bao", "thao_vy", "ACCEPTED", 175),
    ("cristiano", "taylorswift", "ACCEPTED", 290),

    # --- E. KẾT NỐI CHO 4 NGƯỜI GỬI LỜI MỜI TỚI kiettest (số bạn chung chính xác) ---
    # duc_anh -> 5 bạn chung với kiettest: minh_tri, linh_dan, hoang_nam, quoc_bao, thao_vy
    ("duc_anh", "minh_tri", "ACCEPTED", 270),
    ("duc_anh", "linh_dan", "ACCEPTED", 265),
    ("duc_anh", "hoang_nam", "ACCEPTED", 255),
    ("duc_anh", "quoc_bao", "ACCEPTED", 245),
    ("duc_anh", "thao_vy", "ACCEPTED", 230),

    # trung_kien -> 4 bạn chung với kiettest: hoang_nam, quoc_bao, minh_tri, thao_vy
    ("trung_kien", "hoang_nam", "ACCEPTED", 330),
    ("trung_kien", "quoc_bao", "ACCEPTED", 295),
    ("trung_kien", "minh_tri", "ACCEPTED", 215),
    ("trung_kien", "thao_vy", "ACCEPTED", 185),

    # phuong_thao -> 3 bạn chung với kiettest: thu_ha, ngoc_anh, khanh_linh
    ("phuong_thao", "thu_ha", "ACCEPTED", 210),
    ("phuong_thao", "ngoc_anh", "ACCEPTED", 205),
    ("phuong_thao", "khanh_linh", "ACCEPTED", 165),

    # elonmusk -> 2 bạn chung với kiettest: hoang_nam, cristiano
    ("elonmusk", "hoang_nam", "ACCEPTED", 120),
    ("elonmusk", "cristiano", "ACCEPTED", 260),

    # --- F. KẾT NỐI CHO 2 NGƯỜI kiettest ĐÃ GỬI LỜI MỜI ---
    # quang_vinh -> 3 bạn chung với kiettest: khanh_linh, ngoc_anh, taylorswift
    ("quang_vinh", "khanh_linh", "ACCEPTED", 180),
    ("quang_vinh", "ngoc_anh", "ACCEPTED", 170),
    ("quang_vinh", "taylorswift", "ACCEPTED", 110),

    # leomessi -> 2 bạn chung với kiettest: cristiano, taylorswift
    ("leomessi", "cristiano", "ACCEPTED", 370),
    ("leomessi", "taylorswift", "ACCEPTED", 230),

    # --- G. KẾT NỐI CHO 9 GỢI Ý KẾT BẠN CỦA kiettest (số bạn chung đa dạng 5 → 0) ---
    # gia_huy -> 5 bạn chung: minh_tri, linh_dan, hoang_nam, quoc_bao, thao_vy
    ("gia_huy", "minh_tri", "ACCEPTED", 195),
    ("gia_huy", "linh_dan", "ACCEPTED", 180),
    ("gia_huy", "hoang_nam", "ACCEPTED", 175),
    ("gia_huy", "quoc_bao", "ACCEPTED", 160),
    ("gia_huy", "thao_vy", "ACCEPTED", 140),

    # mai_phuong -> 4 bạn chung: linh_dan, thu_ha, ngoc_anh, khanh_linh
    ("mai_phuong", "linh_dan", "ACCEPTED", 220),
    ("mai_phuong", "thu_ha", "ACCEPTED", 198),
    ("mai_phuong", "ngoc_anh", "ACCEPTED", 185),
    ("mai_phuong", "khanh_linh", "ACCEPTED", 155),

    # thanh_truc -> 3 bạn chung: linh_dan, thao_vy, ngoc_anh
    ("thanh_truc", "linh_dan", "ACCEPTED", 235),
    ("thanh_truc", "thao_vy", "ACCEPTED", 162),
    ("thanh_truc", "ngoc_anh", "ACCEPTED", 132),

    # anh_tuan -> 3 bạn chung: quoc_bao, thu_ha, cristiano
    ("anh_tuan", "quoc_bao", "ACCEPTED", 210),
    ("anh_tuan", "thu_ha", "ACCEPTED", 145),
    ("anh_tuan", "cristiano", "ACCEPTED", 90),

    # emmawatson -> 2 bạn chung: taylorswift, ngoc_anh
    ("emmawatson", "taylorswift", "ACCEPTED", 305),
    ("emmawatson", "ngoc_anh", "ACCEPTED", 115),

    # jennierubyjane -> 2 bạn chung: taylorswift, linh_dan
    ("jennierubyjane", "taylorswift", "ACCEPTED", 275),
    ("jennierubyjane", "linh_dan", "ACCEPTED", 85),

    # nhat_minh -> 2 bạn chung: minh_tri, hoang_nam
    ("nhat_minh", "minh_tri", "ACCEPTED", 150),
    ("nhat_minh", "hoang_nam", "ACCEPTED", 125),

    # bao_ngoc -> 1 bạn chung: thao_vy
    ("bao_ngoc", "thao_vy", "ACCEPTED", 105),

    # van_hung -> 0 bạn chung với kiettest (chỉ kết nối ngoài vòng bạn của kiettest)
    ("van_hung", "trung_kien", "ACCEPTED", 240),
    ("van_hung", "nhat_minh", "ACCEPTED", 130),

    # --- H. KẾT NỐI PHONG PHÚ THÊM GIỮA CÁC NGƯỜI DÙNG KHÁC (không ảnh hưởng bạn chung kiettest) ---
    ("duc_anh", "gia_huy", "ACCEPTED", 110),
    ("duc_anh", "nhat_minh", "ACCEPTED", 95),
    ("trung_kien", "gia_huy", "ACCEPTED", 100),
    ("trung_kien", "bao_ngoc", "ACCEPTED", 88),
    ("trung_kien", "elonmusk", "ACCEPTED", 70),
    ("phuong_thao", "mai_phuong", "ACCEPTED", 142),
    ("phuong_thao", "quang_vinh", "ACCEPTED", 128),
    ("anh_tuan", "leomessi", "ACCEPTED", 82),
    ("mai_phuong", "emmawatson", "ACCEPTED", 190),
    ("mai_phuong", "thanh_truc", "ACCEPTED", 160),
    ("thanh_truc", "quang_vinh", "ACCEPTED", 92),
    ("quang_vinh", "jennierubyjane", "ACCEPTED", 64),
    ("emmawatson", "jennierubyjane", "ACCEPTED", 215),
    ("leomessi", "elonmusk", "ACCEPTED", 150),
    ("bao_ngoc", "gia_huy", "ACCEPTED", 75),

    # Một vài lời mời PENDING giữa user khác để bảng tin bạn bè user nào cũng tự nhiên
    ("van_hung", "hoang_nam", "PENDING", 2.4),
    ("bao_ngoc", "minh_tri", "PENDING", 1.1),
    ("anh_tuan", "phuong_thao", "PENDING", 3.5),
]


# ==============================================================================
# 3. 42 BÀI VIẾT VỚI MỐC THỜI GIAN PHONG PHÚ (3 PHÚT → 420 NGÀY TRƯỚC)
#    Key `offset_minutes`: số phút lùi từ `now_utc`
# ==============================================================================
POSTS_SPEC: List[Dict[str, Any]] = [
    # --- Vài phút & vài giờ trước ---
    {
        "key": "p01",
        "author": "kiettest",
        "offset_minutes": 4,
        "visibility": "PUBLIC",
        "content": "Chào mừng mọi người đến với diện mạo mới của #Orbi! Giao diện tông kem giấy ấm áp, nhẹ mắt hơn hẳn và toàn bộ hạ tầng #Microservices (Kafka Outbox, Redis, Elasticsearch) đang chạy cực mượt. Cảm ơn @linh_dan và @minh_tri đã cùng tinh chỉnh từng chi tiết nhỏ.",
        "media": [IMG["laptop_dev"], IMG["ui_sketch"]],
    },
    {
        "key": "p02",
        "author": "linh_dan",
        "offset_minutes": 22,
        "visibility": "PUBLIC",
        "content": "Một nguyên tắc nhỏ khi làm #UIUX: giảm độ chói của nền trắng tinh sang màu oat-linen ấm giúp mắt đỡ mỏi hơn rất nhiều khi đọc bài viết dài. Mọi người thích tông sáng hay chế độ tối espresso hơn trên #Orbi?",
        "media": [IMG["ui_sketch"]],
    },
    {
        "key": "p03",
        "author": "taylorswift",
        "offset_minutes": 48,
        "visibility": "PUBLIC",
        "content": "Acoustic session tonight after rehearsal. Nothing beats turning quiet midnight notes into something thousands of voices will sing together. Thank you for making every night unforgettable. #AmNhac #Orbi",
        "media": [IMG["concert_stage"]],
    },
    {
        "key": "p04",
        "author": "thu_ha",
        "offset_minutes": 115,  # ~2 giờ trước
        "visibility": "PUBLIC",
        "content": "Trưa nay Hà Nội se lạnh, ghé vội quán bún mọc dọc mùng trong ngõ nhỏ Hàng Lược. Nước dùng thanh ngọt, mọc nấm hương giòn sần sật, 45k mà ấm bụng tới chiều luôn! #AmThuc #HaNoi",
        "media": [IMG["ramen_food"], IMG["pho_bowl"]],
    },
    {
        "key": "p05",
        "author": "minh_tri",
        "offset_minutes": 240,  # 4 giờ trước
        "visibility": "PUBLIC",
        "content": "Vừa nâng độ phủ unit test frontend lên 86 test cases xanh rì bằng Vitest + React Testing Library. Cảm giác refactor không còn hồi hộp thật sự rất sướng! #CongNghe #Orbi",
        "media": [IMG["code_screen"]],
    },
    {
        "key": "p06",
        "author": "cristiano",
        "offset_minutes": 390,  # 6 giờ trước
        "visibility": "PUBLIC",
        "content": "Morning recovery and gym session done. Discipline is choosing what you want most over what you want now. Ready for the weekend match! #BongDa #ChayBo",
        "media": [IMG["stadium_ball"]],
    },
    {
        "key": "p07",
        "author": "khanh_linh",
        "offset_minutes": 560,  # 9 giờ trước
        "visibility": "PUBLIC",
        "content": "Đà Lạt sáng nay 16 độ, sương còn vương trên tán thông. Vừa rang xong mẻ Arabica Cầu Đất sơ chế honey, hương hoa cam và caramel rõ lắm. Ghé tiệm làm một bình pour-over nhé! #CaPhe #DaLat",
        "media": [IMG["coffee_pour"], IMG["coffee_latte"]],
    },
    {
        "key": "p08",
        "author": "hoang_nam",
        "offset_minutes": 820,  # 13 giờ trước
        "visibility": "PUBLIC",
        "content": "Chia sẻ nhanh cho anh em làm #Microservices: khi dùng Transactional Outbox Pattern, nhớ tách bước gửi Kafka ra ngoài database transaction bằng TransactionTemplate để không bao giờ nghẽn HikariCP connection pool khi broker bị chậm. #CongNghe",
        "media": [],
    },
    {
        "key": "p09",
        "author": "elonmusk",
        "offset_minutes": 1140,  # 19 giờ trước
        "visibility": "PUBLIC",
        "content": "Static fire test looked super clean. Rapid reusability is the key breakthrough that unlocks everything beyond low Earth orbit. Exciting months ahead! #CongNghe #AI",
        "media": [IMG["rocket_launch"], IMG["earth_space"]],
    },

    # --- 1 đến 6 ngày trước ---
    {
        "key": "p10",
        "author": "ngoc_anh",
        "offset_minutes": 1 * 1440 + 180,
        "visibility": "PUBLIC",
        "content": "Cuộn Kodak Gold 200 mới tráng xong chiều qua. Góc phố cổ Hội An sau cơn mưa rào nhìn bình yên lạ thường. Mình sẽ treo 3 tấm này ở triển lãm nhỏ cuối tháng. #NhiepAnh #DuLich",
        "media": [IMG["street_asia"], IMG["camera_photo"], IMG["sunset_horizon"]],
    },
    {
        "key": "p11",
        "author": "kiettest",
        "offset_minutes": 1 * 1440 + 620,
        "visibility": "FRIENDS_ONLY",
        "content": "Cuối tuần này nhóm mình tính chạy đi Vũng Tàu đổi gió sau đợt release mệt nghỉ. @minh_tri @quoc_bao @thao_vy chốt kèo sáng thứ Bảy 6h xuất phát nha! #DuLich #CaPhe",
        "media": [IMG["beach_blue"]],
    },
    {
        "key": "p12",
        "author": "trung_kien",
        "offset_minutes": 2 * 1440 + 120,
        "visibility": "PUBLIC",
        "content": "Sau 2 tuần tối ưu quantization và KV-cache, độ trễ sinh token cho mô hình tiếng Việt nội bộ giảm từ 62ms xuống còn 19ms/token trên một GPU tầm trung. Toán học thật kỳ diệu. #AI #CongNghe",
        "media": [IMG["circuit_board"]],
    },
    {
        "key": "p13",
        "author": "jennierubyjane",
        "offset_minutes": 2 * 1440 + 510,
        "visibility": "PUBLIC",
        "content": "Golden hour walks in Paris with a film camera and iced matcha. So grateful for the warmest memories from this trip. #DuLich #NhiepAnh",
        "media": [IMG["fashion_paris"], IMG["coffee_latte"]],
    },
    {
        "key": "p14",
        "author": "quoc_bao",
        "offset_minutes": 3 * 1440 + 90,
        "visibility": "PUBLIC",
        "content": "Tổng kết 30 ngày vận hành 13 Docker container trên duy nhất 1 VPS 8GB RAM với Caddy Auto-HTTPS và Redis rate limiting: uptime 99.98%, RAM ổn định quanh 58%. #CongNghe #Microservices",
        "media": [IMG["server_cyber"]],
    },
    {
        "key": "p15",
        "author": "thao_vy",
        "offset_minutes": 3 * 1440 + 480,
        "visibility": "FRIENDS_ONLY",
        "content": "Vừa dọn lại góc đọc sách ở căn hộ mới. Tắt hết thông báo điện thoại sau 22h suốt một tuần qua, giấc ngủ sâu hơn thấy rõ luôn mọi người ạ. #CaPhe",
        "media": [IMG["interior_warm"]],
    },
    {
        "key": "p16",
        "author": "leomessi",
        "offset_minutes": 4 * 1440 + 210,
        "visibility": "PUBLIC",
        "content": "Gran victoria en casa junto a nuestra gente. Seguimos trabajando con humildad y disfrutando cada partido. ¡Vamos! #BongDa",
        "media": [IMG["soccer_pitch"]],
    },
    {
        "key": "p17",
        "author": "anh_tuan",
        "offset_minutes": 4 * 1440 + 700,
        "visibility": "PUBLIC",
        "content": "Hoàn thành bài long run 21km dọc bến Ninh Kiều lúc 5h sáng với pace trung bình 4:52. Không khí miền Tây buổi sớm trong lành quá đỗi! Ai ở Cần Thơ muốn chạy chung cuối tuần nhắn mình nhé. #ChayBo",
        "media": [IMG["running_track"]],
    },
    {
        "key": "p18",
        "author": "emmawatson",
        "offset_minutes": 5 * 1440 + 160,
        "visibility": "PUBLIC",
        "content": "This month's reading list celebrates slow, thoughtful storytelling and essays on rebuilding community in a noisy world. What book stayed with you the longest this year? #Orbi",
        "media": [IMG["books_warm"]],
    },
    {
        "key": "p19",
        "author": "phuong_thao",
        "offset_minutes": 6 * 1440 + 300,
        "visibility": "PUBLIC",
        "content": "Săn mây ở Tà Xùa lần thứ 3 mới trúng ngày biển mây dày đặc như bông. Đứng trên sống lưng khủng long lúc bình minh quên sạch mọi mệt mỏi đường đèo! #DuLich #NhiepAnh",
        "media": [IMG["misty_forest"], IMG["sun_valley"], IMG["starry_peak"], IMG["sunset_horizon"]],
    },

    # --- 1 đến 3 tuần trước ---
    {
        "key": "p20",
        "author": "duc_anh",
        "offset_minutes": 8 * 1440 + 120,
        "visibility": "PUBLIC",
        "content": "Tối ưu animation 120Hz trên iOS và Flutter xong xuôi. Mẹo nhỏ: luôn đo frame drop trên máy thật tầm trung thay vì chỉ tin vào simulator! #CongNghe #UIUX",
        "media": [],
    },
    {
        "key": "p21",
        "author": "quang_vinh",
        "offset_minutes": 10 * 1440 + 240,
        "visibility": "PUBLIC",
        "content": "Thu âm bản demo mộc cho ca khúc mới 'Tháng Mười Hai Có Nắng'. Chỉ một cây guitar thùng và tiếng mưa gõ nhẹ trên mái tôn Đà Lạt. Hy vọng sớm hoàn thiện bản phòng thu tặng mọi người. #AmNhac #DaLat",
        "media": [IMG["guitar_music"]],
    },
    {
        "key": "p22",
        "author": "hoang_nam",
        "offset_minutes": 12 * 1440 + 60,
        "visibility": "FRIENDS_ONLY",
        "content": "Review nhẹ cuốn 'Designing Data-Intensive Applications' lần đọc thứ hai: mỗi lần gặp sự cố replication lag ngoài production quay lại đọc lại thấy sáng ra thêm một chương mới. @kiettest @quoc_bao đã đọc tới chương 9 chưa?",
        "media": [IMG["books_warm"]],
    },
    {
        "key": "p23",
        "author": "thu_ha",
        "offset_minutes": 15 * 1440 + 180,
        "visibility": "PUBLIC",
        "content": "Chuyến food tour Hải Phòng 24 giờ: bánh đa cua bể, nem cua bể, dừa dầm, cà phê cốt dừa và bánh mì que cay. Đi 4 người chia ra chưa tới 300k/người mà no lăn! #AmThuc #DuLich",
        "media": [IMG["pho_bowl"], IMG["ramen_food"], IMG["coffee_latte"]],
    },
    {
        "key": "p24",
        "author": "thanh_truc",
        "offset_minutes": 18 * 1440 + 400,
        "visibility": "PUBLIC",
        "content": "Bàn giao căn hộ 68m² theo phong cách Japandi ấm áp. Bỏ bớt vách ngăn cũ để đón trọn nắng hướng Đông Nam vào phòng khách. Chủ nhà cười tươi suốt buổi nghiệm thu! #UIUX",
        "media": [IMG["interior_warm"], IMG["minimal_desk"]],
    },
    {
        "key": "p25",
        "author": "gia_huy",
        "offset_minutes": 21 * 1440 + 90,
        "visibility": "PUBLIC",
        "content": "Cuối cùng cũng bảo vệ xong đề cương khóa luận tốt nghiệp về hệ thống tìm kiếm toàn văn kết hợp Kafka và Elasticsearch! Cảm ơn anh @hoang_nam đã góp ý rất nhiều cho phần sơ đồ kiến trúc. #CongNghe #Microservices",
        "media": [IMG["team_office"]],
    },
    {
        "key": "p26",
        "author": "mai_phuong",
        "offset_minutes": 25 * 1440 + 300,
        "visibility": "PUBLIC",
        "content": "Huế những ngày cuối thu dịu dàng quá. Đọc một trang sách cũ bên ly trà nóng, nghe tiếng chuông chùa xa xa thấy lòng chậm lại hẳn một nhịp. #CaPhe",
        "media": [IMG["books_warm"], IMG["coffee_pour"]],
    },

    # --- 1 đến 3 tháng trước ---
    {
        "key": "p27",
        "author": "linh_dan",
        "offset_minutes": 34 * 1440,
        "visibility": "PUBLIC",
        "content": "Bán đảo Sơn Trà chiều nắng đẹp, chạy xe máy một vòng quanh đường ven biển là sạc đầy lại pin sáng tạo cho cả tuần. #DuLich #NhiepAnh",
        "media": [IMG["beach_blue"], IMG["sunset_horizon"]],
    },
    {
        "key": "p28",
        "author": "nhat_minh",
        "offset_minutes": 41 * 1440,
        "visibility": "PUBLIC",
        "content": "Hoàn thành màn chơi đầu tiên cho game indie lấy cảm hứng từ ngõ nhỏ Hà Nội năm 2000. Tự vẽ sprite, tự làm hiệu ứng ánh đèn đường và tiếng rao đêm, tuy lâu nhưng cực kỳ vui! #CongNghe #AmNhac",
        "media": [IMG["gradient_art"]],
    },
    {
        "key": "p29",
        "author": "minh_tri",
        "offset_minutes": 49 * 1440,
        "visibility": "FRIENDS_ONLY",
        "content": "Cắm trại qua đêm trên đèo Hải Vân cùng hội bạn thân. 2 giờ sáng bầu trời trong vắt nhìn rõ cả dải ngân hà bằng mắt thường! #DuLich #NhiepAnh",
        "media": [IMG["starry_peak"]],
    },
    {
        "key": "p30",
        "author": "bao_ngoc",
        "offset_minutes": 56 * 1440,
        "visibility": "PUBLIC",
        "content": "Một bài học xương máu khi phân tích dữ liệu: biểu đồ đẹp cỡ nào cũng vô nghĩa nếu chưa kiểm tra dữ liệu trùng lặp và bản ghi mồ côi trước khi tính tổng! #AI #CongNghe",
        "media": [],
    },
    {
        "key": "p31",
        "author": "van_hung",
        "offset_minutes": 66 * 1440,
        "visibility": "PUBLIC",
        "content": "Checklist bảo mật cơ bản cho mọi hệ thống Microservices: không tin header từ client, xác thực chữ ký nội bộ ở downstream, rate-limit theo user + IP ở Gateway và thu hồi JWT qua blacklist khi logout. #CongNghe #Microservices",
        "media": [IMG["server_cyber"]],
    },
    {
        "key": "p32",
        "author": "cristiano",
        "offset_minutes": 76 * 1440,
        "visibility": "PUBLIC",
        "content": "Back on the pitch under the floodlights. Every single goal means just as much as the first one. Thank you for the incredible support from fans around the world, including Vietnam! #BongDa",
        "media": [IMG["stadium_ball"], IMG["soccer_pitch"]],
    },
    {
        "key": "p33",
        "author": "khanh_linh",
        "offset_minutes": 88 * 1440,
        "visibility": "FRIENDS_ONLY",
        "content": "Thử nghiệm công thức cold brew ủ vỏ cam quế 18 tiếng. Mấy bạn Đà Lạt cuối tuần ghé làm chuột bạch miễn phí nhé! @ngoc_anh @thu_ha @linh_dan #CaPhe #DaLat",
        "media": [IMG["coffee_latte"]],
    },
    {
        "key": "p34",
        "author": "kiettest",
        "offset_minutes": 96 * 1440,
        "visibility": "PRIVATE",
        "content": "[Ghi chú riêng] Lộ trình quý tới cho Orbi: hoàn thiện bộ test CI, nâng độ phủ JaCoCo > 70%, tối ưu bundle code-splitting Vite và viết tài liệu kiến trúc chi tiết. #Orbi",
        "media": [],
    },

    # --- 4 đến 10 tháng trước ---
    {
        "key": "p35",
        "author": "taylorswift",
        "offset_minutes": 122 * 1440,
        "visibility": "PUBLIC",
        "content": "Spending a quiet rainy Sunday organizing lyric journals from the past five years. Funny how a single line scribbled on a plane ticket can become someone's favorite bridge. #AmNhac",
        "media": [IMG["guitar_music"], IMG["concert_stage"]],
    },
    {
        "key": "p36",
        "author": "ngoc_anh",
        "offset_minutes": 148 * 1440,
        "visibility": "FRIENDS_ONLY",
        "content": "Bộ ảnh hậu trường buổi workshop nhiếp ảnh đường phố cuối tuần rồi. Lâu lắm mới gặp nhiều bạn trẻ mê máy film đến thế! #NhiepAnh",
        "media": [IMG["camera_photo"]],
    },
    {
        "key": "p37",
        "author": "trung_kien",
        "offset_minutes": 176 * 1440,
        "visibility": "PUBLIC",
        "content": "Cảm nhận sau buổi meetup #AI ở Hà Nội: cộng đồng kỹ sư Việt Nam ngày càng thực chiến hơn, tập trung giải bài toán thật thay vì chỉ chạy theo trend. #CongNghe",
        "media": [IMG["team_office"]],
    },
    {
        "key": "p38",
        "author": "phuong_thao",
        "offset_minutes": 210 * 1440,
        "visibility": "PUBLIC",
        "content": "Mùa lúa chín Mù Cang Chải đẹp như tranh sơn dầu. Gửi tặng mọi người chút sắc vàng dịu mắt từ Tây Bắc! #DuLich #NhiepAnh",
        "media": [IMG["sun_valley"], IMG["misty_forest"]],
    },
    {
        "key": "p39",
        "author": "elonmusk",
        "offset_minutes": 255 * 1440,
        "visibility": "PUBLIC",
        "content": "First principles thinking: question every requirement, delete unnecessary parts, simplify, accelerate, and only then automate. Works for rockets and software alike. #CongNghe",
        "media": [IMG["earth_space"]],
    },
    {
        "key": "p40",
        "author": "anh_tuan",
        "offset_minutes": 305 * 1440,
        "visibility": "PUBLIC",
        "content": "Kỷ niệm huy chương giải marathon đầu năm. Nhớ lúc km thứ 35 chân muốn dừng lại, nhờ tiếng cổ vũ dọc đường mà bứt về đích thành công! #ChayBo",
        "media": [IMG["running_track"]],
    },

    # --- Hơn 1 năm trước ---
    {
        "key": "p41",
        "author": "leomessi",
        "offset_minutes": 382 * 1440,
        "visibility": "PUBLIC",
        "content": "Un año lleno de emociones inolvidables dentro y fuera de la cancha. Gracias a todos por el cariño incondicional. #BongDa",
        "media": [IMG["soccer_pitch"], IMG["stadium_ball"]],
    },
    {
        "key": "p42",
        "author": "kiettest",
        "offset_minutes": 418 * 1440,
        "visibility": "PUBLIC",
        "content": "Commit đầu tiên khởi tạo dự án mạng xã hội phân tán #Orbi! Bắt đầu với Spring Cloud Gateway, auth-service và một niềm tin rằng mình sẽ đưa nó chạy thật trên production. #CongNghe #Microservices",
        "media": [IMG["minimal_desk"]],
    },
]


# ==============================================================================
# 4. ~114 BÌNH LUẬN (72 GỐC + 42 PHẢN HỒI 1 CẤP) — NỘI DUNG TỰ NHIÊN, ĐÚNG NGỮ CẢNH
#    Mỗi entry: (post_key, author, text, frac_of_age, [ (reply_author, reply_text, reply_frac), ... ])
#    frac_of_age thuộc (0, 1): vị trí thời gian tính từ post.created_at → now_utc (0.1 = ngay sau post, 0.9 = gần hiện tại)
# ==============================================================================
COMMENTS_SPEC: List[Tuple[str, str, str, float, List[Tuple[str, str, float]]]] = [
    ("p01", "linh_dan", "Nhìn tông kem giấy với điểm nhấn terracotta lên bản thật êm mắt quá luôn!", 0.25, [
        ("kiettest", "Nhờ bảng màu @linh_dan chọn quá chuẩn đó, dark mode cũng ấm áp nữa!", 0.55),
    ]),
    ("p01", "minh_tri", "Vòng hào quang tích xanh mới nhìn nổi bật mà vẫn sang ghê @kiettest.", 0.42, [
        ("hoang_nam", "Chuẩn, không bị chói mắt như neon cũ.", 0.72),
    ]),
    ("p01", "thu_ha", "Chúc mừng team ra mắt diện mạo mới của Orbi nhé! Tối nay ăn mừng thôi.", 0.65, []),
    ("p01", "quoc_bao", "Latency qua Gateway đo nãy giờ dưới 20ms, quá mượt!", 0.80, []),

    ("p02", "kiettest", "Mình dùng sáng ban ngày, tối bật espresso dark mode là hết bài.", 0.22, [
        ("linh_dan", "Đúng đúng, mình cũng thiết kế hai chế độ cho hai khung giờ đó!", 0.58),
    ]),
    ("p02", "thao_vy", "Khoái nhất kiểu typography tiêu đề Bricolage Grotesque, nhìn như tạp chí.", 0.45, []),
    ("p02", "thanh_truc", "Màu nền này giống hệt tông giấy linen trong nội thất Japandi luôn chị ơi.", 0.75, [
        ("linh_dan", "Dân kiến trúc nhận ra liền ha @thanh_truc!", 0.90),
    ]),

    ("p03", "quang_vinh", "Those acoustic arrangements are pure magic. Waiting for the live recording!", 0.18, [
        ("taylorswift", "Thank you so much! Acoustic sets are always my favorite part of the night.", 0.52),
    ]),
    ("p03", "linh_dan", "Đang vừa làm thiết kế vừa nghe album của chị, chill hết nấc!", 0.44, []),
    ("p03", "jennierubyjane", "The stage lighting looks dreamy as always!", 0.70, []),

    ("p04", "hoang_nam", "Quán này sáng nào cuối tuần cũng đông nghịt, đi sau 9h là hết dọc mùng.", 0.20, [
        ("thu_ha", "Chuẩn dân thổ địa Hà Nội rồi anh @hoang_nam ơi!", 0.48),
    ]),
    ("p04", "mai_phuong", "Nhìn tô bún bốc khói giữa trời lạnh mà thèm ngang luôn chị Hà.", 0.52, []),
    ("p04", "kiettest", "Lưu lại liền, tháng sau ra Hà Nội nhất định ghé thử!", 0.78, [
        ("thu_ha", "Ra tới nơi nhắn chị dẫn đi nguyên tour phố cổ luôn nhé!", 0.91),
    ]),

    ("p05", "hoang_nam", "Thêm 311 test JaCoCo bên backend nữa là gần 400 test tự động rồi, quá yên tâm.", 0.25, [
        ("minh_tri", "CI chạy xanh một phát thấy đời tươi hẳn anh ạ!", 0.55),
    ]),
    ("p05", "duc_anh", "Có mock luôn STOMP WebSocket với Axios mutex không ông?", 0.62, [
        ("minh_tri", "Có đủ luôn nha, test cả portal modal với click-outside nữa.", 0.84),
    ]),
    ("p05", "gia_huy", "Học hỏi cách viết test của mấy anh để áp dụng vô đồ án tốt nghiệp!", 0.76, []),

    ("p06", "anh_tuan", "Nguồn cảm hứng tập luyện số 1 của tôi suốt 10 năm qua! SIUUU!", 0.16, []),
    ("p06", "kiettest", "Legend! Unmatched consistency and mentality.", 0.38, [
        ("cristiano", "Appreciate the support! Stay focused and keep pushing.", 0.68),
    ]),
    ("p06", "leomessi", "Siempre entrenando al máximo!", 0.74, []),

    ("p07", "ngoc_anh", "Chừa cho tui một gói 250g rang light nha @khanh_linh!", 0.18, [
        ("khanh_linh", "Đã dán tên cất riêng góc tủ cho nàng rồi đó!", 0.42),
    ]),
    ("p07", "thu_ha", "Mẻ honey đợt trước pha V60 thơm ngập cả phòng luôn.", 0.50, []),
    ("p07", "quang_vinh", "Chiều nay mang guitar qua tiệm uống cà phê nhé!", 0.72, [
        ("khanh_linh", "Hoan nghênh luôn, chiều nay trời dự báo có nắng nhẹ đẹp lắm.", 0.88),
    ]),

    ("p08", "quoc_bao", "Case này mình dính một lần rồi, Kafka lag 10 giây là DB pool cạn sạch ngay.", 0.15, [
        ("hoang_nam", "Đúng rồi, tách 3 pha LOCK → SEND → MARK_SENT là êm ru ngay.", 0.40),
    ]),
    ("p08", "kiettest", "Nhờ áp dụng pattern này mà Orbi chạy ổn định hẳn, không mất event nào.", 0.55, []),
    ("p08", "van_hung", "Thêm cơ chế DEAD_LETTER cho poison-pill JSON nữa là chuẩn bài production.", 0.75, [
        ("hoang_nam", "Chính xác, retry tối đa 3 lần cho lỗi mạng và đẩy thẳng DLQ nếu JSON hỏng.", 0.90),
    ]),

    ("p09", "trung_kien", "Watching booster catches still feels like science fiction come true.", 0.22, []),
    ("p09", "hoang_nam", "Telemetry bandwidth on these tests must be massive.", 0.54, []),
    ("p09", "gia_huy", "Quá đỉnh! Đợi ngày livestream phóng chính thức.", 0.80, []),

    ("p10", "linh_dan", "Màu film Kodak Gold ấm và mịn quá, tấm thứ 2 ánh sáng đẹp xuất sắc!", 0.14, [
        ("ngoc_anh", "Cảm ơn @linh_dan nha, đứng canh đúng 10 phút sau khi tạnh mưa đó!", 0.35),
    ]),
    ("p10", "phuong_thao", "Cuối tháng triển lãm ở đường nào Hội An thế chị, em chạy ra xem với!", 0.48, [
        ("ngoc_anh", "Ở một quán trà nhỏ đường Trần Phú, có poster chị tag em liền nha.", 0.68),
    ]),
    ("p10", "emmawatson", "The warm light after rain in Hoi An is breathtaking.", 0.78, []),

    # p11 là FRIENDS_ONLY của kiettest -> CHỈ bạn bè ACCEPTED của kiettest mới bình luận!
    ("p11", "minh_tri", "Chốt cứng! Mình lo playlist nhạc trên xe với máy ảnh nha.", 0.18, [
        ("kiettest", "Tuyệt vời, nhớ mang tripod chụp hoàng hôn bãi Sau!", 0.42),
    ]),
    ("p11", "quoc_bao", "6h có mặt ở Hàng Xanh, ghé ăn bánh khọt rồi cafe view biển.", 0.50, []),
    ("p11", "thao_vy", "Okela! Để mình book trước homestay gần biển cho cả nhóm.", 0.72, [
        ("kiettest", "Đỉnh quá PM @thao_vy ơi, chốt liền!", 0.86),
    ]),

    ("p12", "hoang_nam", "19ms/token trên 1 GPU tầm trung là con số quá ấn tượng rồi Kiên.", 0.20, [
        ("trung_kien", "Dạ dùng INT4 AWQ kết hợp paged attention cải thiện rõ lắm anh.", 0.50),
    ]),
    ("p12", "bao_ngoc", "Khi nào anh viết blog chia sẻ benchmark chi tiết em hóng với nhé!", 0.64, []),
    ("p12", "gia_huy", "Em xin tài liệu tham khảo phần KV-cache với ạ!", 0.82, []),

    ("p13", "taylorswift", "Save me a matcha next time we're both in Paris!", 0.15, [
        ("jennierubyjane", "Deal!! Already know the cutest spot for us.", 0.38),
    ]),
    ("p13", "linh_dan", "Visual và màu ảnh đỉnh quá luôn!", 0.62, []),

    ("p14", "hoang_nam", "Caddy auto-HTTPS đúng là chân ái cho single-VPS deployment.", 0.25, [
        ("quoc_bao", "Vừa gọn config vừa tự renew cert không phải lo cronjob nữa anh.", 0.55),
    ]),
    ("p14", "kiettest", "Set memory limit cho từng JVM với Virtual Threads tiết kiệm RAM dã man.", 0.70, []),

    # p15 là FRIENDS_ONLY của thao_vy -> bạn bè ACCEPTED của thao_vy: kiettest, minh_tri, linh_dan, hoang_nam, quoc_bao, duc_anh, trung_kien, gia_huy, thanh_truc, bao_ngoc
    ("p15", "linh_dan", "Góc nhà nhìn ấm áp quá, cái đèn sàn đặt đúng chỗ ghê!", 0.22, [
        ("thao_vy", "Cảm ơn nàng, cũng nhờ @thanh_truc tư vấn phối màu gỗ đó.", 0.52),
    ]),
    ("p15", "thanh_truc", "Ánh đèn vàng 2700K buổi tối giúp dễ buồn ngủ hơn nhiều luôn chị.", 0.64, []),
    ("p15", "bao_ngoc", "Phải học theo thói quen tắt điện thoại sau 22h của chị Vy mới được.", 0.80, []),

    ("p16", "anh_tuan", "Trận này hai pha kiến tạo đúng đẳng cấp thiên tài!", 0.20, []),
    ("p16", "cristiano", "Gran nivel como siempre!", 0.58, []),

    ("p17", "quoc_bao", "Pace 4:52 cho 21km quá khủng, mình chạy 10km pace 6 đã thở dốc rồi!", 0.19, [
        ("anh_tuan", "Cứ chạy đều zone 2 ba buổi một tuần là tự nhiên lên lực nhanh lắm Bảo ơi.", 0.48),
    ]),
    ("p17", "thu_ha", "Chạy xong làm tô hủ tiếu bến Ninh Kiều là chuẩn bài!", 0.72, []),

    ("p18", "mai_phuong", "I recently reread 'The Little Prince' and 'Letters to a Young Poet' — both feel timeless.", 0.18, [
        ("emmawatson", "Two absolute treasures. They read differently at every chapter of life.", 0.45),
    ]),
    ("p18", "taylorswift", "Just ordered two from your last club pick!", 0.70, []),

    ("p19", "thu_ha", "4 tấm ảnh tấm nào cũng như ảnh nền máy tính luôn Thảo ơi!", 0.16, [
        ("phuong_thao", "Hôm đó trời thương lắm chị, 6h sáng nắng lên chiếu vàng rực cả thung lũng.", 0.42),
    ]),
    ("p19", "ngoc_anh", "Tháng 11 tới rủ team lên lại một chuyến chụp film nha!", 0.56, []),
    ("p19", "khanh_linh", "Đẹp nín thở luôn, ước gì có bình cà phê nóng ngồi ngay đó.", 0.78, []),

    ("p20", "minh_tri", "Web cũng vậy, mở DevTools throttle CPU 4x ra thấy ngay chỗ lag.", 0.30, [
        ("duc_anh", "Chuẩn không cần chỉnh!", 0.60),
    ]),
    ("p20", "nhat_minh", "Làm game mobile còn đau đầu vụ thermal throttling sau 15 phút nữa.", 0.75, []),

    ("p21", "khanh_linh", "Đặt trước ghế hàng đầu buổi mini-show ra mắt bài này nha!", 0.20, [
        ("quang_vinh", "Chắc chắn rồi, sẽ hát mộc đầu tiên ở tiệm của @khanh_linh!", 0.48),
    ]),
    ("p21", "phuong_thao", "Nghe cái tên bài hát đã thấy mùi gió lạnh Đà Lạt rồi anh ơi.", 0.65, []),
    ("p21", "ngoc_anh", "Cần chụp ảnh bìa single thì hú em liền nhé!", 0.82, []),

    # p22 là FRIENDS_ONLY của hoang_nam -> bạn bè ACCEPTED của hoang_nam: kiettest, minh_tri, linh_dan, quoc_bao, thao_vy, duc_anh, trung_kien, gia_huy, nhat_minh, elonmusk
    ("p22", "kiettest", "Em mới cày xong chương 7 về Transactions, đọc phần Write Skew mà mở mang đầu óc!", 0.25, [
        ("hoang_nam", "Chương 7 với chương 9 là hai chương đáng tiền nhất cả cuốn đó em.", 0.55),
    ]),
    ("p22", "quoc_bao", "Em đọc đi đọc lại phần Consensus vẫn phải lấy giấy bút vẽ lại cho thấm.", 0.68, []),

    ("p23", "kiettest", "Bánh đa cua bể Hải Phòng là đỉnh cao ẩm thực miền Bắc luôn!", 0.24, []),
    ("p23", "linh_dan", "Gửi mình xin list địa chỉ 5 quán đó với @thu_ha ơi!", 0.50, [
        ("thu_ha", "Để tối nay chị tổng hợp ghim thành bài mới tag em nhé!", 0.76),
    ]),
    ("p23", "anh_tuan", "Xem bài này lúc 11h đêm thật sự là thử thách ý chí...", 0.85, []),

    ("p24", "linh_dan", "Không gian thoáng và dịu mắt quá, ánh sáng tự nhiên quá đẹp!", 0.22, [
        ("thanh_truc", "Cảm ơn chị Đan nhiều ạ!", 0.50),
    ]),
    ("p24", "mai_phuong", "Mơ ước có một phòng khách tối giản đúng kiểu này.", 0.72, []),

    ("p25", "hoang_nam", "Chúc mừng em nhé @gia_huy! Cứ giữ vững tinh thần làm thật đo thật là bảo vệ tốt.", 0.18, [
        ("gia_huy", "Em cảm ơn anh Nam nhiều lắm ạ!", 0.44),
    ]),
    ("p25", "minh_tri", "Chúc mừng em, cần review phần frontend demo cứ nhắn anh!", 0.60, []),
    ("p25", "bao_ngoc", "Xịn quá bạn ơi, trà sữa ăn mừng thôi!", 0.80, []),

    ("p26", "emmawatson", "Hue sounds wonderfully peaceful. Adding it to my travel list.", 0.30, []),
    ("p26", "ngoc_anh", "Nhớ những buổi chiều đi dạo cầu gỗ lim ở Huế quá @mai_phuong.", 0.58, [
        ("mai_phuong", "Hôm nào rảnh bắt tàu hỏa ra Huế chơi với mình mấy hôm nha!", 0.82),
    ]),

    ("p27", "duc_anh", "Đoạn đường lên cây đa ngàn năm chiều mát rượi luôn.", 0.28, []),
    ("p27", "kiettest", "Đà Nẵng đúng là thành phố đáng sống nhất luôn!", 0.62, [
        ("linh_dan", "Hôm nào bay ra đây team mình đi vòng Sơn Trà nha @kiettest.", 0.84),
    ]),

    ("p28", "minh_tri", "Khi nào có bản demo trên itch.io nhớ gửi link anh chơi thử nhé!", 0.24, [
        ("nhat_minh", "Chắc tầm cuối tháng sau có demo 20 phút, em sẽ gửi anh test đầu tiên!", 0.54),
    ]),
    ("p28", "van_hung", "Ý tưởng phố cổ năm 2000 hoài niệm quá, ủng hộ nhiệt tình!", 0.74, []),

    # p29 là FRIENDS_ONLY của minh_tri -> bạn bè ACCEPTED: kiettest, linh_dan, hoang_nam, quoc_bao, thao_vy, duc_anh, trung_kien, gia_huy, nhat_minh
    ("p29", "kiettest", "Phơi sáng bao nhiêu giây mà dải ngân hà lên nét căng thế Trí?", 0.22, [
        ("minh_tri", "20 giây, ISO 3200, khẩu f/1.8 trên ống góc rộng 16mm nha ông.", 0.50),
    ]),
    ("p29", "duc_anh", "Trời hôm đó không có mây may ghê, bữa trước tui lên gặp sương mù trắng xóa.", 0.72, []),

    ("p30", "trung_kien", "Garbage in, garbage out — quy tắc vàng trong cả Data lẫn ML.", 0.32, [
        ("bao_ngoc", "Chuẩn luôn anh, 70% thời gian là làm sạch và kiểm chứng dữ liệu!", 0.64),
    ]),
    ("p30", "kiettest", "Câu này quá đúng với lúc viết database seeder luôn haha.", 0.80, []),

    ("p31", "hoang_nam", "Checklist ngắn gọn mà trúng hết những lỗ hổng hay gặp nhất.", 0.26, []),
    ("p31", "quoc_bao", "Lưu lại để rà soát trước mỗi đợt deploy production!", 0.62, [
        ("van_hung", "Có cần mình chia sẻ thêm script audit header Gateway thì nhắn nhé.", 0.85),
    ]),

    ("p32", "kiettest", "Love from Vietnam! We never miss a match.", 0.25, []),
    ("p32", "anh_tuan", "Việt Nam luôn cổ vũ anh! SIUUU!", 0.58, []),

    # p33 là FRIENDS_ONLY của khanh_linh -> bạn bè ACCEPTED: kiettest, linh_dan, thu_ha, ngoc_anh, phuong_thao, quang_vinh, mai_phuong
    ("p33", "ngoc_anh", "Nghe mùi cam quế là thấy hợp mùa lạnh rồi, đăng ký 1 suất!", 0.22, []),
    ("p33", "thu_ha", "Ship về Hà Nội được không cô chủ tiệm ơi!", 0.52, [
        ("khanh_linh", "Đóng chai thủy tinh hút chân không gửi bay ra luôn cho chị nè!", 0.78),
    ]),

    # p34 là PRIVATE của kiettest -> chỉ chính tác giả có thể comment (hoặc để 1 self-note comment!)
    ("p34", "kiettest", "Cập nhật: JaCoCo backend đã vượt 70.12% (311 tests), frontend đạt 86 tests!", 0.88, []),

    ("p35", "emmawatson", "Handwritten journals hold a kind of honesty keyboards never quite capture.", 0.26, [
        ("taylorswift", "Couldn't agree more. Half the pages have coffee rings on them too.", 0.55),
    ]),
    ("p35", "quang_vinh", "Mình cũng luôn giữ một cuốn sổ tay nhỏ trong bao đàn!", 0.74, []),

    # p36 là FRIENDS_ONLY của ngoc_anh -> bạn bè ACCEPTED: kiettest, linh_dan, thu_ha, khanh_linh, phuong_thao, quang_vinh, mai_phuong, thanh_truc, emmawatson
    ("p36", "linh_dan", "Đợt tới có workshop ở Đà Nẵng nhớ rủ mình tham gia với nhé!", 0.30, [
        ("ngoc_anh", "Nhất định rồi, đang tìm không gian cà phê xinh ở Hải Châu nè.", 0.62),
    ]),
    ("p36", "kiettest", "Nhìn máy film cổ điển mê thật sự.", 0.78, []),

    ("p37", "van_hung", "Mong meetup tới có thêm chủ đề AI Security / Prompt Injection.", 0.34, [
        ("trung_kien", "Ý tưởng hay quá, để mình đề xuất với ban tổ chức kỳ sau nhé!", 0.66),
    ]),
    ("p37", "gia_huy", "Tiếc quá ở Sài Gòn không bay ra tham dự được, có slide chia sẻ không anh?", 0.80, []),

    ("p38", "mai_phuong", "Sắc vàng đẹp dịu dàng quá em ơi!", 0.28, []),
    ("p38", "ngoc_anh", "Góc chụp từ đồi Mâm Xôi nhìn xuống hùng vĩ thật.", 0.64, [
        ("phuong_thao", "Dạ em dậy từ 4 rưỡi leo lên chọn góc trước khi đông người đó chị!", 0.86),
    ]),

    ("p39", "hoang_nam", "Step 2 ('delete the part or process') saves more engineering hours than any tool.", 0.35, []),
    ("p39", "kiettest", "Always great advice before adding another abstraction layer.", 0.72, []),

    ("p40", "cristiano", "Keep going! The last kilometers are won in the mind.", 0.28, [
        ("anh_tuan", "Thank you legend!! That means everything!", 0.56),
    ]),
    ("p40", "quoc_bao", "Ngưỡng mộ ý chí của ông anh quá!", 0.78, []),

    ("p41", "anh_tuan", "Mãi là GOAT trong lòng người hâm mộ bóng đá!", 0.30, []),
    ("p41", "kiettest", "Congratulations on another unforgettable year!", 0.66, []),

    ("p42", "minh_tri", "Nhớ lại ngày đầu mới dựng docker-compose mà giờ đã lên hẳn Orbi hoàn chỉnh rồi!", 0.35, [
        ("kiettest", "Hơn 1 năm mà nhìn lại học được bao nhiêu thứ từ lỗi thật luôn ông ạ.", 0.68),
    ]),
    ("p42", "hoang_nam", "Chúc mừng hành trình bền bỉ của team!", 0.82, []),
]


# ==============================================================================
# 5. TIN NHẮN TRỰC TIẾP 1-1 (CHỈ GIỮA CÁC CẶP BẠN BÈ ACCEPTED)
#    Tuple: (sender, recipient, content, offset_minutes, is_read)
# ==============================================================================
DIRECT_MESSAGES_SPEC: List[Tuple[str, str, str, int, bool]] = [
    # Hội thoại 1: kiettest <-> linh_dan (gần đây nhất, 1 tin chưa đọc)
    ("linh_dan", "kiettest", "Kiệt ơi, mình vừa gửi bản cập nhật màu vòng tích xanh mới rồi nha.", 180, True),
    ("kiettest", "linh_dan", "Mình vừa xem xong, gradient terracotta pha vàng hổ phách với xanh ngọc đẹp xuất sắc luôn!", 165, True),
    ("linh_dan", "kiettest", "Chuẩn tông Orbi ha! À nhớ kiểm tra cả nền dark mode espresso xem có cân đối không nhé.", 150, True),
    ("kiettest", "linh_dan", "Đã test cả sáng lẫn tối rồi, mượt và dễ nhìn lắm.", 45, True),
    ("linh_dan", "kiettest", "Tuyệt vời! Chiều nay rảnh đi cafe bàn tiếp phần profile nhé?", 8, False),

    # Hội thoại 2: kiettest <-> minh_tri (vài giờ trước)
    ("minh_tri", "kiettest", "Ông chạy lại bộ test frontend chưa? 86/86 pass xanh rì luôn đó.", 420, True),
    ("kiettest", "minh_tri", "Rồi nha, độ phủ tăng từ 15% lên hơn 41% luôn, quá ổn áp!", 395, True),
    ("minh_tri", "kiettest", "Sáng thứ Bảy đi Vũng Tàu nhớ dậy đúng giờ, không được ngủ quên nha 😂", 210, True),
    ("kiettest", "minh_tri", "Yên tâm, đặt 3 cái báo thức rồi!", 195, True),

    # Hội thoại 3: kiettest <-> hoang_nam (2 ngày trước)
    ("kiettest", "hoang_nam", "Anh Nam ơi, bộ JaCoCo backend em bổ sung test lên 70.12% rồi ạ, không chạm dòng code main nào.", 2 * 1440 + 180, True),
    ("hoang_nam", "kiettest", "Quá chỉn chu! Nhất là test cho VNPayUtils, WebSocketConfig với 4 OutboxPublisher.", 2 * 1440 + 120, True),
    ("kiettest", "hoang_nam", "Dạ em cũng vừa làm sạch và viết lại seeder có bộ verify tự động 100% luôn.", 2 * 1440 + 60, True),
    ("hoang_nam", "kiettest", "Đỉnh đó em, hôm nào ra Hà Nội anh mời bún chả nhé!", 1 * 1440 + 300, False),

    # Hội thoại 4: kiettest <-> thu_ha (1 tuần trước)
    ("thu_ha", "kiettest", "Chị mới gửi list 5 quán bún ngon ở phố cổ cho em tham khảo nè.", 9 * 1440 + 120, True),
    ("kiettest", "thu_ha", "Cảm ơn chị Hà nhiều nha, nhìn quán nào cũng hấp dẫn!", 9 * 1440 + 60, True),
    ("thu_ha", "kiettest", "Quán ở Hàng Lược nhớ đi sớm trước 9h kẻo hết dọc mùng nha.", 9 * 1440 + 20, True),

    # Hội thoại 5: kiettest <-> ngoc_anh (1 tháng trước — test hiển thị '1 tháng trước' + hover tooltip)
    ("ngoc_anh", "kiettest", "Bộ ảnh Hội An chị chụp xong rồi, em lấy làm banner trang Orbi thoải mái nhé.", 36 * 1440 + 180, True),
    ("kiettest", "ngoc_anh", "Ánh sáng đẹp quá chị ơi! Em cảm ơn chị Ngọc Ánh nhiều ạ.", 36 * 1440 + 100, True),
    ("ngoc_anh", "kiettest", "Không có gì nè, chúc dự án chạy thật mượt nhé!", 35 * 1440 + 600, True),

    # Hội thoại 6: kiettest <-> quoc_bao (3 ngày trước)
    ("quoc_bao", "kiettest", "Container Postgres, Redis, Kafka với Elasticsearch nãy mình check đều healthy hết rồi.", 3 * 1440 + 200, True),
    ("kiettest", "quoc_bao", "Cảm ơn Bảo nhiều nha!", 3 * 1440 + 140, True),

    # Hội thoại phụ giữa các user khác (test đa người dùng)
    ("linh_dan", "ngoc_anh", "Cuối tuần mình chạy vô Hội An uống trà nhé nàng!", 4 * 1440, True),
    ("ngoc_anh", "linh_dan", "Oke luôn, tới nơi gọi mình ra đón nha!", 4 * 1440 - 30, True),
    ("khanh_linh", "thu_ha", "Em đã gửi cà phê Arabica honey ra Hà Nội cho chị rồi ạ.", 5 * 1440, True),
    ("thu_ha", "khanh_linh", "Chị nhận được mã vận đơn rồi, cảm ơn em gái nhiều!", 5 * 1440 - 40, True),
]


# ==============================================================================
# XÂY DỰNG DỮ LIỆU & KIỂM CHỨNG TIỀN ĐIỀU KIỆN (PRE-FLIGHT)
# ==============================================================================
class SeedDataset:
    def __init__(self, now_utc: dt.datetime) -> None:
        self.now = now_utc.astimezone(dt.timezone.utc).replace(microsecond=0)
        self.sf = HistoricalSnowflake()

        self.users: Dict[str, Dict[str, Any]] = {}
        self.friendships: List[Dict[str, Any]] = []
        self.accepted_adj: Dict[str, Set[str]] = defaultdict(set)
        self.pending_in: Dict[str, Set[str]] = defaultdict(set)
        self.pending_out: Dict[str, Set[str]] = defaultdict(set)
        self.payment_orders: List[Dict[str, Any]] = []
        self.posts: Dict[str, Dict[str, Any]] = {}
        self.posts_ordered: List[Dict[str, Any]] = []
        self.comments: List[Dict[str, Any]] = []
        self.post_likes: List[Dict[str, Any]] = []
        self.comment_likes: List[Dict[str, Any]] = []
        self.direct_messages: List[Dict[str, Any]] = []
        self.notifications: List[Dict[str, Any]] = []

        self._build_users()
        self._build_friendships()
        self._build_posts()
        self._build_comments()
        self._build_likes()
        self._build_direct_messages()
        self._build_notifications()
        self._validate_all_invariants()

    def _build_users(self) -> None:
        seen_emails: Set[str] = set()
        seen_usernames: Set[str] = set()
        for spec in USERS_SPEC:
            uname = spec["username"]
            email = spec["email"]
            assert re.match(r"^[a-zA-Z0-9_]{4,50}$", uname), f"Username không hợp lệ: {uname}"
            assert uname.lower() not in seen_usernames, f"Trùng username: {uname}"
            assert email.lower() not in seen_emails, f"Trùng email: {email}"
            assert len(spec["bio"]) <= 200, f"Bio quá 200 ký tự cho {uname}: {len(spec['bio'])}"
            assert len(spec["full_name"]) <= 100, f"full_name quá 100 ký tự cho {uname}"

            seen_usernames.add(uname.lower())
            seen_emails.add(email.lower())

            uid = deterministic_uuid("user", uname)
            pid = deterministic_uuid("profile", uname)
            joined_at = self.now - dt.timedelta(days=spec["joined_days_ago"])
            is_verified = bool(spec.get("is_verified", False))
            verified_at = (
                self.now - dt.timedelta(days=spec["verified_days_ago"])
                if is_verified
                else None
            )

            record = {
                **spec,
                "user_id": uid,
                "profile_id": pid,
                "joined_at": joined_at,
                "is_verified": is_verified,
                "verified_at": verified_at,
            }
            self.users[uname] = record

            if is_verified:
                assert verified_at is not None
                order_code = int(self.sf.for_instant(verified_at))
                self.payment_orders.append({
                    "id": deterministic_uuid("payment", uname),
                    "user_id": uid,
                    "order_code": order_code,
                    "amount": "50000.00",
                    "package_type": "LIFETIME",
                    "status": "SUCCESS",
                    "payment_method": "VNPAY",
                    "transaction_no": f"VNP{str(order_code)[-10:]}",
                    "bank_code": "NCB",
                    "description": f"Thanh toan tich xanh Orbi Verified cho @{uname}",
                    "created_at": verified_at - dt.timedelta(minutes=2),
                    "updated_at": verified_at,
                    "paid_at": verified_at,
                })

    def _build_friendships(self) -> None:
        seen_pairs: Set[Tuple[str, str]] = set()
        for req, rec, status, days_ago in FRIENDSHIPS_SPEC:
            assert req in self.users, f"Unknown requester: {req}"
            assert rec in self.users, f"Unknown receiver: {rec}"
            assert req != rec, f"Self-loop friendship: {req}"
            assert status in {"ACCEPTED", "PENDING"}, f"Unsupported seed status: {status}"
            pair = (min(req, rec), max(req, rec))
            assert pair not in seen_pairs, f"Duplicate/reverse friendship edge: {pair}"
            seen_pairs.add(pair)

            created_at = self.now - dt.timedelta(seconds=int(days_ago * 86400))
            updated_at = created_at + dt.timedelta(minutes=15) if status == "ACCEPTED" else created_at
            fs_id = deterministic_uuid("friendship", f"{req}->{rec}")

            self.friendships.append({
                "id": fs_id,
                "requester": req,
                "receiver": rec,
                "requester_id": self.users[req]["user_id"],
                "receiver_id": self.users[rec]["user_id"],
                "status": status,
                "created_at": created_at,
                "updated_at": updated_at,
            })

            if status == "ACCEPTED":
                self.accepted_adj[req].add(rec)
                self.accepted_adj[rec].add(req)
            elif status == "PENDING":
                self.pending_out[req].add(rec)
                self.pending_in[rec].add(req)

    def can_view_post(self, viewer: str, post: Dict[str, Any]) -> bool:
        author = post["author"]
        vis = post["visibility"]
        if viewer == author:
            return True
        if vis == "PUBLIC":
            return True
        if vis == "FRIENDS_ONLY":
            return viewer in self.accepted_adj[author]
        return False

    def _build_posts(self) -> None:
        # Sắp xếp từ cũ → mới để Snowflake ID tăng dần hoàn toàn khớp created_at
        ordered = sorted(POSTS_SPEC, key=lambda x: -x["offset_minutes"])
        for spec in ordered:
            author = spec["author"]
            assert author in self.users, f"Unknown post author: {author}"
            assert spec["visibility"] in {"PUBLIC", "FRIENDS_ONLY", "PRIVATE"}
            created_at = self.now - dt.timedelta(minutes=spec["offset_minutes"])
            post_id = self.sf.for_instant(created_at)

            # Kiểm tra mọi @mention trong nội dung đều khớp username thật
            for m in re.findall(r"(?<![A-Za-z0-9_])@([A-Za-z0-9_]{3,50})", spec["content"]):
                assert m in self.users, f"Bài {spec['key']} nhắc @{m} không tồn tại!"

            post_rec = {
                "key": spec["key"],
                "id": post_id,
                "author": author,
                "user_id": self.users[author]["user_id"],
                "content": spec["content"],
                "visibility": spec["visibility"],
                "media_urls": list(spec.get("media", [])),
                "created_at": created_at,
                "updated_at": created_at,
                "is_edited": False,
            }
            self.posts[spec["key"]] = post_rec
            self.posts_ordered.append(post_rec)

    def _build_comments(self) -> None:
        latest_allowed = self.now - dt.timedelta(seconds=20)
        for post_key, author, text, frac, replies in COMMENTS_SPEC:
            assert post_key in self.posts, f"Comment referencing unknown post: {post_key}"
            assert author in self.users, f"Comment referencing unknown user: {author}"
            post = self.posts[post_key]
            assert self.can_view_post(author, post), (
                f"Vi phạm quyền xem! @{author} không được bình luận bài {post['visibility']} ({post_key}) của @{post['author']}"
            )
            for m in re.findall(r"(?<![A-Za-z0-9_])@([A-Za-z0-9_]{3,50})", text):
                assert m in self.users, f"Comment trên {post_key} nhắc @{m} không tồn tại!"

            span_secs = max(60.0, (latest_allowed - post["created_at"]).total_seconds())
            root_offset = max(15, int(span_secs * frac))
            root_time = min(latest_allowed - dt.timedelta(seconds=10), post["created_at"] + dt.timedelta(seconds=root_offset))
            assert root_time > post["created_at"], f"Root comment time <= post time on {post_key}"
            root_id = self.sf.for_instant(root_time)

            root_rec = {
                "id": root_id,
                "post_key": post_key,
                "post_id": post["id"],
                "author": author,
                "user_id": self.users[author]["user_id"],
                "parent_id": None,
                "parent_author": None,
                "content": text,
                "created_at": root_time,
                "updated_at": root_time,
                "is_edited": False,
            }
            self.comments.append(root_rec)

            prev_reply_time = root_time
            for r_author, r_text, r_frac in replies:
                assert r_author in self.users, f"Reply referencing unknown user: {r_author}"
                assert self.can_view_post(r_author, post), (
                    f"Vi phạm quyền xem! @{r_author} không được reply bài {post['visibility']} ({post_key})"
                )
                for m in re.findall(r"(?<![A-Za-z0-9_])@([A-Za-z0-9_]{3,50})", r_text):
                    assert m in self.users, f"Reply trên {post_key} nhắc @{m} không tồn tại!"

                cand_offset = max(int(span_secs * r_frac), int((prev_reply_time - post["created_at"]).total_seconds()) + 5)
                reply_time = min(latest_allowed, post["created_at"] + dt.timedelta(seconds=cand_offset))
                if reply_time <= prev_reply_time:
                    reply_time = prev_reply_time + dt.timedelta(seconds=3)
                assert reply_time <= self.now, f"Reply time in future on {post_key}"
                prev_reply_time = reply_time

                reply_id = self.sf.for_instant(reply_time)
                self.comments.append({
                    "id": reply_id,
                    "post_key": post_key,
                    "post_id": post["id"],
                    "author": r_author,
                    "user_id": self.users[r_author]["user_id"],
                    "parent_id": root_id,
                    "parent_author": author,
                    "content": r_text,
                    "created_at": reply_time,
                    "updated_at": reply_time,
                    "is_edited": False,
                })

    def _build_likes(self) -> None:
        all_users = list(self.users.keys())
        latest_allowed = self.now - dt.timedelta(seconds=10)
        seen_post_likes: Set[Tuple[str, str]] = set()

        for idx, post in enumerate(self.posts_ordered):
            if post["visibility"] == "PRIVATE":
                continue

            author = post["author"]
            eligible = [u for u in all_users if u != author and self.can_view_post(u, post)]
            # Ưu tiên bạn bè & người đã comment, người nổi tiếng có nhiều like hơn
            is_celeb = author in {"cristiano", "leomessi", "taylorswift", "elonmusk", "emmawatson", "jennierubyjane"}
            target_count = 14 if is_celeb else (7 if post["visibility"] == "PUBLIC" else 5)
            # Xoay vòng deterministically để mỗi bài có tập người thích đa dạng
            friends_first = sorted(eligible, key=lambda u: (0 if u in self.accepted_adj[author] else 1, (all_users.index(u) + idx * 3) % len(all_users)))
            chosen = friends_first[: min(target_count, len(friends_first))]

            span_secs = max(30.0, (latest_allowed - post["created_at"]).total_seconds())
            for j, liker in enumerate(chosen):
                key = (post["id"], self.users[liker]["user_id"])
                if key in seen_post_likes:
                    continue
                seen_post_likes.add(key)
                like_time = min(
                    latest_allowed,
                    post["created_at"] + dt.timedelta(seconds=max(5, int(span_secs * ((j + 1) / (len(chosen) + 2))))),
                )
                self.post_likes.append({
                    "post_key": post["key"],
                    "post_id": post["id"],
                    "post_author": author,
                    "liker": liker,
                    "user_id": self.users[liker]["user_id"],
                    "created_at": like_time,
                })

        # Comment likes (~85-100 lượt thích bình luận tự nhiên)
        seen_comment_likes: Set[Tuple[str, str]] = set()
        for c_idx, c in enumerate(self.comments):
            post = self.posts[c["post_key"]]
            if post["visibility"] == "PRIVATE":
                continue
            eligible = [u for u in all_users if u != c["author"] and self.can_view_post(u, post)]
            # Tác giả bài viết thường thích bình luận gốc + 1-2 người bạn
            pick: List[str] = []
            if post["author"] != c["author"]:
                pick.append(post["author"])
            if c["parent_id"] is None and eligible:
                extra = eligible[(c_idx * 5) % len(eligible)]
                if extra not in pick:
                    pick.append(extra)
                if c_idx % 3 == 0:
                    extra2 = eligible[(c_idx * 7 + 2) % len(eligible)]
                    if extra2 not in pick:
                        pick.append(extra2)

            span_secs = max(10.0, (latest_allowed - c["created_at"]).total_seconds())
            for k, liker in enumerate(pick):
                key = (c["id"], self.users[liker]["user_id"])
                if key in seen_comment_likes:
                    continue
                seen_comment_likes.add(key)
                like_time = min(
                    latest_allowed,
                    c["created_at"] + dt.timedelta(seconds=max(2, int(span_secs * 0.3 * (k + 1)))),
                )
                self.comment_likes.append({
                    "comment_id": c["id"],
                    "post_id": post["id"],
                    "comment_author": c["author"],
                    "liker": liker,
                    "user_id": self.users[liker]["user_id"],
                    "created_at": like_time,
                })

    def _build_direct_messages(self) -> None:
        for i, (sender, recipient, content, offset_min, is_read) in enumerate(DIRECT_MESSAGES_SPEC):
            assert sender in self.users and recipient in self.users
            assert sender != recipient
            assert recipient in self.accepted_adj[sender], (
                f"Tin nhắn trực tiếp giữa @{sender} và @{recipient} nhưng họ CHƯA phải bạn bè ACCEPTED!"
            )
            sid = self.users[sender]["user_id"]
            rid = self.users[recipient]["user_id"]
            msg_time = self.now - dt.timedelta(minutes=offset_min)
            self.direct_messages.append({
                "id": deterministic_uuid("dm", f"{i}:{sender}:{recipient}:{offset_min}"),
                "conversation_id": build_conversation_id(sid, rid),
                "sender_id": sid,
                "recipient_id": rid,
                "content": content,
                "is_read": is_read,
                "created_at": msg_time,
                "updated_at": msg_time,
            })

    def _build_notifications(self) -> None:
        def add_notif(
            key: str,
            recipient: str,
            actor: str,
            action_type: str,
            target_id: str,
            suffix: str,
            when: dt.datetime,
            is_read: bool,
        ) -> None:
            if recipient == actor:
                return
            actor_u = self.users[actor]
            self.notifications.append({
                "id": deterministic_uuid("notif", key),
                "event_id": deterministic_uuid("notif-evt", key),
                "recipient_id": self.users[recipient]["user_id"],
                "actor_id": actor_u["user_id"],
                "actor_name": actor_u["full_name"],
                "actor_avatar_url": actor_u["avatar_url"],
                "action_type": action_type,
                "target_id": target_id,
                "content": f"{actor_u['full_name']} {suffix}",
                "is_read": is_read,
                "created_at": when,
                "updated_at": when,
            })

        # 1. Thông báo cho các lời mời kết bạn PENDING
        for fs in self.friendships:
            if fs["status"] == "PENDING":
                unread = fs["receiver"] == "kiettest" and (self.now - fs["created_at"]).total_seconds() < 4 * 86400
                add_notif(
                    f"freq:{fs['id']}",
                    fs["receiver"],
                    fs["requester"],
                    "FRIEND_REQUEST",
                    fs["id"],
                    SUFFIX_FRIEND_REQUEST,
                    fs["created_at"],
                    is_read=not unread,
                )
            elif fs["status"] == "ACCEPTED" and (self.now - fs["updated_at"]).days <= 60:
                add_notif(
                    f"facc:{fs['id']}",
                    fs["requester"],
                    fs["receiver"],
                    "FRIEND_ACCEPTED",
                    fs["id"],
                    SUFFIX_FRIEND_ACCEPTED,
                    fs["updated_at"],
                    is_read=True,
                )

        # 2. Thông báo cho bình luận & phản hồi gần đây (60 ngày gần nhất)
        for c in self.comments:
            post = self.posts[c["post_key"]]
            age_hours = (self.now - c["created_at"]).total_seconds() / 3600.0
            if age_hours > 60 * 24:
                continue
            unread_for_kiet = post["author"] == "kiettest" and age_hours < 24
            add_notif(
                f"cmt:{c['id']}:owner",
                post["author"],
                c["author"],
                "COMMENT",
                post["id"],
                SUFFIX_COMMENT,
                c["created_at"],
                is_read=not unread_for_kiet,
            )
            if c["parent_author"] and c["parent_author"] != post["author"]:
                unread_reply = c["parent_author"] == "kiettest" and age_hours < 48
                add_notif(
                    f"cmt:{c['id']}:parent",
                    c["parent_author"],
                    c["author"],
                    "COMMENT",
                    post["id"],
                    SUFFIX_REPLY_COMMENT,
                    c["created_at"],
                    is_read=not unread_reply,
                )

        # 3. Thông báo like bài viết mới nhất cho kiettest (tối đa 6 cái gần nhất)
        kiet_likes = sorted(
            [lk for lk in self.post_likes if lk["post_author"] == "kiettest"],
            key=lambda x: x["created_at"],
            reverse=True,
        )[:6]
        for idx, lk in enumerate(kiet_likes):
            add_notif(
                f"plike:{lk['post_id']}:{lk['liker']}",
                "kiettest",
                lk["liker"],
                "LIKE",
                lk["post_id"],
                SUFFIX_LIKE,
                lk["created_at"],
                is_read=(idx >= 2),
            )

        # 4. Một vài thông báo like bình luận cho kiettest
        kiet_clikes = sorted(
            [lk for lk in self.comment_likes if lk["comment_author"] == "kiettest"],
            key=lambda x: x["created_at"],
            reverse=True,
        )[:3]
        for idx, lk in enumerate(kiet_clikes):
            add_notif(
                f"clike:{lk['comment_id']}:{lk['liker']}",
                "kiettest",
                lk["liker"],
                "LIKE_COMMENT",
                lk["post_id"],
                SUFFIX_LIKE_COMMENT,
                lk["created_at"],
                is_read=(idx >= 1),
            )

    def _validate_all_invariants(self) -> None:
        # Đảm bảo số lượng như yêu cầu
        assert len(self.users) == 26, f"Expected 26 users, got {len(self.users)}"
        assert len(self.posts_ordered) >= 40, f"Expected >=40 posts, got {len(self.posts_ordered)}"
        assert len(self.comments) >= 100, f"Expected >=100 comments, got {len(self.comments)}"

        # Verify payment orders == verified users
        verified_uids = {u["user_id"] for u in self.users.values() if u["is_verified"]}
        paid_uids = {p["user_id"] for p in self.payment_orders}
        assert verified_uids == paid_uids, "Mismatch giữa verified users và payment_orders!"

        # Verify comment depth <= 1 and monotonic timestamps
        comment_by_id = {c["id"]: c for c in self.comments}
        for c in self.comments:
            post = self.posts[c["post_key"]]
            assert post["created_at"] < c["created_at"] <= self.now
            if c["parent_id"] is not None:
                parent = comment_by_id[c["parent_id"]]
                assert parent["parent_id"] is None, f"Comment lồng quá 1 cấp: {c['id']}"
                assert parent["post_id"] == c["post_id"], f"Reply khác post_id: {c['id']}"
                assert parent["created_at"] < c["created_at"], f"Reply timestamp <= parent: {c['id']}"

        # Verify Snowflake monotonicity on posts
        for i in range(1, len(self.posts_ordered)):
            prev_p = self.posts_ordered[i - 1]
            curr_p = self.posts_ordered[i]
            assert prev_p["created_at"] <= curr_p["created_at"]
            assert int(prev_p["id"]) < int(curr_p["id"]), "Snowflake ID bài viết không tăng dần theo created_at!"

        # Verify kiettest mutual friends math explicitly
        assert len(self.accepted_adj["kiettest"]) == 10
        assert len(self.pending_in["kiettest"]) == 4
        assert len(self.pending_out["kiettest"]) == 2
        expected_mutuals = {
            "duc_anh": 5, "trung_kien": 4, "phuong_thao": 3, "elonmusk": 2,
            "quang_vinh": 3, "leomessi": 2,
            "gia_huy": 5, "mai_phuong": 4, "thanh_truc": 3, "anh_tuan": 3,
            "emmawatson": 2, "jennierubyjane": 2, "nhat_minh": 2, "bao_ngoc": 1, "van_hung": 0,
        }
        for uname, exp in expected_mutuals.items():
            actual = len(self.accepted_adj["kiettest"] & self.accepted_adj[uname])
            assert actual == exp, f"Sai số bạn chung giữa kiettest và {uname}: expected={exp}, actual={actual}"

    def generate_sql(self) -> str:
        lines: List[str] = [
            "BEGIN;",
            "SET TIME ZONE 'UTC';",
            "",
            "-- 1. Xóa sạch toàn bộ dữ liệu cũ (bảo toàn 100% flyway_schema_history_*)",
            "DELETE FROM comment_likes;",
            "DELETE FROM post_likes;",
            "DELETE FROM post_comments;",
            "DELETE FROM posts;",
            "DELETE FROM direct_messages;",
            "DELETE FROM conversation_cleared_watermarks;",
            "DELETE FROM notifications;",
            "DELETE FROM payment_orders;",
            "DELETE FROM refresh_tokens;",
            "DELETE FROM friend_connections_cache;",
            "DO $$ BEGIN",
            "    IF to_regclass('public.blocked_connections_cache') IS NOT NULL THEN",
            "        EXECUTE 'DELETE FROM blocked_connections_cache';",
            "    END IF;",
            "END $$;",
            "DELETE FROM friendships;",
            "DELETE FROM user_profiles_cache;",
            "DELETE FROM author_profiles_cache;",
            "DELETE FROM outbox_events;",
            "DELETE FROM user_outbox_events;",
            "DELETE FROM friendship_outbox_events;",
            "DELETE FROM post_outbox_events;",
            "DELETE FROM user_profiles;",
            "DELETE FROM users;",
            "",
            "-- 2. Khởi tạo lại tài khoản Admin hệ thống (KHÔNG đưa vào user_profiles_cache / friendships / ES users)",
            (
                "INSERT INTO users (id, username, email, password_hash, is_active, role, deleted, "
                "registration_full_name, auth_provider, created_at, updated_at) VALUES ("
                "'admin-system-id', 'admin', 'admin@orbi.local', "
                f"{sql_str(ADMIN_PASSWORD_HASH)}, true, 'ROLE_ADMIN', false, "
                "'Quản Trị Viên Hệ Thống', 'LOCAL', "
                f"{sql_ts_tz(self.now - dt.timedelta(days=540))}, {sql_ts_tz(self.now)});"
            ),
            (
                "INSERT INTO user_profiles (id, user_id, username, full_name, first_name, last_name, "
                "bio, role, is_active, is_verified, verified_at, deleted, created_at, updated_at) VALUES ("
                "'admin-profile-id', 'admin-system-id', 'admin', 'Quản Trị Viên Hệ Thống', "
                "'Admin', 'Orbi', 'Tài khoản quản trị & kiểm duyệt hệ thống Orbi.', "
                "'ROLE_ADMIN', true, true, "
                f"{sql_ts_tz(self.now - dt.timedelta(days=540))}, false, "
                f"{sql_ts_tz(self.now - dt.timedelta(days=540))}, {sql_ts_tz(self.now)});"
            ),
            "",
            "-- 3. Nạp 26 tài khoản người dùng (users, user_profiles, user_profiles_cache, author_profiles_cache)",
        ]

        for u in self.users.values():
            lines.append(
                "INSERT INTO users (id, username, email, password_hash, is_active, role, deleted, "
                "registration_full_name, auth_provider, created_at, updated_at) VALUES ("
                f"{sql_str(u['user_id'])}, {sql_str(u['username'])}, {sql_str(u['email'])}, "
                f"{sql_str(USER_PASSWORD_HASH)}, true, 'ROLE_USER', false, "
                f"{sql_str(u['full_name'])}, 'LOCAL', "
                f"{sql_ts_tz(u['joined_at'])}, {sql_ts_tz(u['joined_at'])});"
            )
            lines.append(
                "INSERT INTO user_profiles (id, user_id, username, full_name, first_name, last_name, "
                "bio, dob, gender, avatar_url, cover_url, is_verified, verified_at, role, is_active, "
                "deleted, created_at, updated_at) VALUES ("
                f"{sql_str(u['profile_id'])}, {sql_str(u['user_id'])}, {sql_str(u['username'])}, "
                f"{sql_str(u['full_name'])}, {sql_str(u['first_name'])}, {sql_str(u['last_name'])}, "
                f"{sql_str(u['bio'])}, {sql_str(u['dob'])}, {sql_str(u['gender'])}, "
                f"{sql_str(u['avatar_url'])}, {sql_str(u['cover_url'])}, "
                f"{sql_bool(u['is_verified'])}, {sql_ts_tz(u['verified_at'])}, 'ROLE_USER', true, false, "
                f"{sql_ts_tz(u['joined_at'])}, {sql_ts_tz(u['verified_at'] or u['joined_at'])});"
            )
            lines.append(
                "INSERT INTO user_profiles_cache (user_id, username, display_name, avatar_url, is_verified, updated_at) VALUES ("
                f"{sql_str(u['user_id'])}, {sql_str(u['username'])}, {sql_str(u['full_name'])}, "
                f"{sql_str(u['avatar_url'])}, {sql_bool(u['is_verified'])}, {sql_ts_naive(u['verified_at'] or u['joined_at'])});"
            )
            lines.append(
                "INSERT INTO author_profiles_cache (user_id, username, display_name, avatar_url, is_verified, updated_at) VALUES ("
                f"{sql_str(u['user_id'])}, {sql_str(u['username'])}, {sql_str(u['full_name'])}, "
                f"{sql_str(u['avatar_url'])}, {sql_bool(u['is_verified'])}, {sql_ts_naive(u['verified_at'] or u['joined_at'])});"
            )

        lines.append("")
        lines.append("-- 4. Nạp payment_orders (khớp 1-1 với 12 tài khoản tích xanh)")
        for po in self.payment_orders:
            lines.append(
                "INSERT INTO payment_orders (id, user_id, order_code, amount, package_type, status, "
                "payment_method, transaction_no, bank_code, description, created_at, updated_at, paid_at) VALUES ("
                f"{sql_str(po['id'])}, {sql_str(po['user_id'])}, {po['order_code']}, {po['amount']}, "
                f"{sql_str(po['package_type'])}, {sql_str(po['status'])}, {sql_str(po['payment_method'])}, "
                f"{sql_str(po['transaction_no'])}, {sql_str(po['bank_code'])}, {sql_str(po['description'])}, "
                f"{sql_ts_tz(po['created_at'])}, {sql_ts_tz(po['updated_at'])}, {sql_ts_tz(po['paid_at'])});"
            )

        lines.append("")
        lines.append("-- 5. Nạp friendships & friend_connections_cache (đối xứng 2 chiều cho ACCEPTED)")
        for fs in self.friendships:
            lines.append(
                "INSERT INTO friendships (id, requester_id, receiver_id, status, deleted, created_at, updated_at) VALUES ("
                f"{sql_str(fs['id'])}, {sql_str(fs['requester_id'])}, {sql_str(fs['receiver_id'])}, "
                f"{sql_str(fs['status'])}, false, {sql_ts_tz(fs['created_at'])}, {sql_ts_tz(fs['updated_at'])});"
            )
            if fs["status"] == "ACCEPTED":
                lines.append(
                    "INSERT INTO friend_connections_cache (user_id, friend_id, created_at) VALUES "
                    f"({sql_str(fs['requester_id'])}, {sql_str(fs['receiver_id'])}, {sql_ts_naive(fs['updated_at'])}), "
                    f"({sql_str(fs['receiver_id'])}, {sql_str(fs['requester_id'])}, {sql_ts_naive(fs['updated_at'])});"
                )

        lines.append("")
        lines.append("-- 6. Nạp 42 bài viết (Snowflake ID khớp created_at UTC)")
        for p in self.posts_ordered:
            media_json = json.dumps(p["media_urls"], ensure_ascii=False)
            lines.append(
                "INSERT INTO posts (id, user_id, content, visibility, media_urls, is_edited, deleted, created_at, updated_at) VALUES ("
                f"{sql_str(p['id'])}, {sql_str(p['user_id'])}, {sql_str(p['content'])}, "
                f"{sql_str(p['visibility'])}, {sql_str(media_json)}::jsonb, {sql_bool(p['is_edited'])}, false, "
                f"{sql_ts_naive(p['created_at'])}, {sql_ts_naive(p['updated_at'])});"
            )

        lines.append("")
        lines.append("-- 7. Nạp bình luận gốc & phản hồi 1 cấp (Snowflake ID khớp created_at UTC)")
        for c in self.comments:
            lines.append(
                "INSERT INTO post_comments (id, post_id, user_id, parent_id, content, is_edited, deleted, created_at, updated_at) VALUES ("
                f"{sql_str(c['id'])}, {sql_str(c['post_id'])}, {sql_str(c['user_id'])}, {sql_str(c['parent_id'])}, "
                f"{sql_str(c['content'])}, {sql_bool(c['is_edited'])}, false, "
                f"{sql_ts_naive(c['created_at'])}, {sql_ts_naive(c['updated_at'])});"
            )

        lines.append("")
        lines.append("-- 8. Nạp lượt thích bài viết & bình luận")
        for lk in self.post_likes:
            lines.append(
                "INSERT INTO post_likes (post_id, user_id, created_at) VALUES ("
                f"{sql_str(lk['post_id'])}, {sql_str(lk['user_id'])}, {sql_ts_naive(lk['created_at'])});"
            )
        for lk in self.comment_likes:
            lines.append(
                "INSERT INTO comment_likes (comment_id, user_id, created_at) VALUES ("
                f"{sql_str(lk['comment_id'])}, {sql_str(lk['user_id'])}, {sql_ts_naive(lk['created_at'])});"
            )

        lines.append("")
        lines.append("-- 9. Nạp tin nhắn trực tiếp 1-1")
        for dm in self.direct_messages:
            lines.append(
                "INSERT INTO direct_messages (id, conversation_id, sender_id, recipient_id, content, is_read, deleted, created_at, updated_at) VALUES ("
                f"{sql_str(dm['id'])}, {sql_str(dm['conversation_id'])}, {sql_str(dm['sender_id'])}, "
                f"{sql_str(dm['recipient_id'])}, {sql_str(dm['content'])}, {sql_bool(dm['is_read'])}, false, "
                f"{sql_ts_naive(dm['created_at'])}, {sql_ts_naive(dm['updated_at'])});"
            )

        lines.append("")
        lines.append("-- 10. Nạp thông báo")
        for n in self.notifications:
            lines.append(
                "INSERT INTO notifications (id, event_id, recipient_id, actor_id, actor_name, actor_avatar_url, "
                "action_type, target_id, content, is_read, deleted, created_at, updated_at) VALUES ("
                f"{sql_str(n['id'])}, {sql_str(n['event_id'])}, {sql_str(n['recipient_id'])}, "
                f"{sql_str(n['actor_id'])}, {sql_str(n['actor_name'])}, {sql_str(n['actor_avatar_url'])}, "
                f"{sql_str(n['action_type'])}, {sql_str(n['target_id'])}, {sql_str(n['content'])}, "
                f"{sql_bool(n['is_read'])}, false, {sql_ts_naive(n['created_at'])}, {sql_ts_naive(n['updated_at'])});"
            )

        lines.append("")
        lines.append("COMMIT;")
        return "\n".join(lines) + "\n"


# ==============================================================================
# TƯƠNG TÁC POSTGRESQL, ELASTICSEARCH, REDIS & REST API
# ==============================================================================
def run_psql(sql: str, fetch: bool = False) -> str:
    cmd = [
        "docker", "exec", "-i", PG_CONTAINER,
        "psql", "-U", PG_USER, "-d", PG_DB,
        "-v", "ON_ERROR_STOP=1",
    ]
    if fetch:
        cmd.extend(["-t", "-A"])
    proc = subprocess.run(cmd, input=sql.encode("utf-8"), stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if proc.returncode != 0:
        raise RuntimeError(f"PostgreSQL error:\n{proc.stderr.decode('utf-8', errors='replace')}")
    return proc.stdout.decode("utf-8", errors="replace").strip()


def flush_redis() -> None:
    cmd = ["docker", "exec", REDIS_CONTAINER, "redis-cli"]
    if REDIS_PASSWORD:
        cmd.extend(["-a", REDIS_PASSWORD])
    cmd.append("FLUSHALL")
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if proc.returncode != 0:
        raise RuntimeError(f"Redis FLUSHALL failed: {proc.stderr.decode()}")


def http_json(
    method: str,
    url: str,
    body: Any = None,
    headers: Optional[Dict[str, str]] = None,
    raw_ndjson: Optional[str] = None,
    allow_status: Iterable[int] = (),
) -> Tuple[int, Any]:
    hdrs = dict(headers or {})
    data: Optional[bytes] = None
    if raw_ndjson is not None:
        data = raw_ndjson.encode("utf-8")
        hdrs.setdefault("Content-Type", "application/x-ndjson")
    elif body is not None:
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")

    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            txt = resp.read().decode("utf-8")
            return resp.status, (json.loads(txt) if txt.strip() else {})
    except urllib.error.HTTPError as e:
        txt = e.read().decode("utf-8", errors="replace")
        if e.code in allow_status:
            try:
                return e.code, json.loads(txt) if txt.strip() else {}
            except Exception:
                return e.code, txt
        raise RuntimeError(f"HTTP {e.code} {method} {url}: {txt[:400]}") from e


def rebuild_elasticsearch(dataset: SeedDataset, es_url: str) -> None:
    # 1. Xóa index cũ
    http_json("DELETE", f"{es_url}/users", allow_status=(404,))
    http_json("DELETE", f"{es_url}/posts", allow_status=(404,))

    # 2. Tạo lại index với mapping chuẩn Spring Data Elasticsearch
    users_mapping = {
        "mappings": {
            "properties": {
                "_class": {"type": "keyword", "index": False, "doc_values": False},
                "id": {"type": "text", "fields": {"keyword": {"type": "keyword", "ignore_above": 256}}},
                "userId": {"type": "keyword"},
                "username": {"type": "text"},
                "fullName": {"type": "text"},
                "avatarUrl": {"type": "keyword"},
                "isVerified": {"type": "boolean"},
                "isActive": {"type": "boolean"},
            }
        }
    }
    posts_mapping = {
        "mappings": {
            "properties": {
                "_class": {"type": "keyword", "index": False, "doc_values": False},
                "id": {"type": "text", "fields": {"keyword": {"type": "keyword", "ignore_above": 256}}},
                "userId": {"type": "keyword"},
                "authorName": {"type": "text"},
                "authorAvatarUrl": {"type": "keyword"},
                "mediaUrls": {"type": "keyword"},
                "content": {"type": "text"},
                "visibility": {"type": "keyword"},
                "createdAt": {"type": "date"},
            }
        }
    }
    http_json("PUT", f"{es_url}/users", body=users_mapping)
    http_json("PUT", f"{es_url}/posts", body=posts_mapping)

    # 3. Bulk index users (chỉ 26 ROLE_USER, KHÔNG index admin-system-id) & 42 posts
    bulk_lines: List[str] = []
    for u in dataset.users.values():
        bulk_lines.append(json.dumps({"index": {"_index": "users", "_id": u["user_id"]}}))
        bulk_lines.append(json.dumps({
            "_class": "com.orbi.search.document.UserDocument",
            "id": u["user_id"],
            "userId": u["user_id"],
            "username": u["username"],
            "fullName": u["full_name"],
            "avatarUrl": u["avatar_url"],
            "isVerified": u["is_verified"],
            "isActive": True,
        }, ensure_ascii=False))

    for p in dataset.posts_ordered:
        author_u = dataset.users[p["author"]]
        bulk_lines.append(json.dumps({"index": {"_index": "posts", "_id": p["id"]}}))
        bulk_lines.append(json.dumps({
            "_class": "com.orbi.search.document.PostDocument",
            "id": p["id"],
            "userId": p["user_id"],
            "authorName": author_u["full_name"],
            "authorAvatarUrl": author_u["avatar_url"],
            "mediaUrls": p["media_urls"],
            "content": p["content"],
            "visibility": p["visibility"],
            "createdAt": iso_utc_ms(p["created_at"]),
        }, ensure_ascii=False))

    ndjson = "\n".join(bulk_lines) + "\n"
    _, bulk_res = http_json("POST", f"{es_url}/_bulk?refresh=true", raw_ndjson=ndjson)
    if bulk_res.get("errors"):
        failed = [it for it in bulk_res.get("items", []) if it.get("index", {}).get("error")]
        raise RuntimeError(f"Elasticsearch bulk indexing errors: {failed[:3]}")


# ==============================================================================
# BỘ KIỂM CHỨNG TOÀN VẸN (SQL + ELASTICSEARCH + LIVE REST API)
# ==============================================================================
def verify_all(dataset: Optional[SeedDataset], es_url: str, gateway_url: str) -> None:
    print(f"\n{Colors.BOLD}{Colors.HEADER}🔎 BẮT ĐẦU KIỂM CHỨNG TOÀN VẸN DỮ LIỆU (SQL + ES + LIVE API){Colors.END}")

    # --- A. SQL Invariants ---
    sql_checks = {
        "users_regular_count": "SELECT count(*) FROM users WHERE role = 'ROLE_USER' AND deleted = false;",
        "users_admin_count": "SELECT count(*) FROM users WHERE role = 'ROLE_ADMIN' AND deleted = false;",
        "profiles_mismatch": "SELECT count(*) FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id WHERE p.user_id IS NULL;",
        "upc_orphans": "SELECT count(*) FROM user_profiles_cache WHERE user_id NOT IN (SELECT id FROM users WHERE role = 'ROLE_USER');",
        "upc_missing": "SELECT count(*) FROM users WHERE role = 'ROLE_USER' AND id NOT IN (SELECT user_id FROM user_profiles_cache);",
        "upc_has_admin": "SELECT count(*) FROM user_profiles_cache WHERE user_id = 'admin-system-id';",
        "apc_orphans": "SELECT count(*) FROM author_profiles_cache WHERE user_id NOT IN (SELECT id FROM users WHERE role = 'ROLE_USER');",
        "apc_missing": "SELECT count(*) FROM users WHERE role = 'ROLE_USER' AND id NOT IN (SELECT user_id FROM author_profiles_cache);",
        "verified_cache_drift": """
            SELECT count(*) FROM user_profiles p
            JOIN user_profiles_cache uc ON uc.user_id = p.user_id
            JOIN author_profiles_cache ac ON ac.user_id = p.user_id
            WHERE p.is_verified != uc.is_verified OR p.is_verified != ac.is_verified
               OR p.username != uc.username OR p.full_name != uc.display_name;
        """,
        "payment_verified_mismatch": """
            SELECT count(*) FROM user_profiles p
            WHERE p.role = 'ROLE_USER' AND p.is_verified = true
              AND NOT EXISTS (SELECT 1 FROM payment_orders po WHERE po.user_id = p.user_id AND po.status = 'SUCCESS');
        """,
        "fs_self_loops": "SELECT count(*) FROM friendships WHERE requester_id = receiver_id;",
        "fs_admin_edges": "SELECT count(*) FROM friendships WHERE requester_id = 'admin-system-id' OR receiver_id = 'admin-system-id';",
        "fs_deleted_rows": "SELECT count(*) FROM friendships WHERE deleted = true;",
        "fs_dup_symmetric": """
            SELECT count(*) FROM (
                SELECT LEAST(requester_id, receiver_id), GREATEST(requester_id, receiver_id)
                FROM friendships GROUP BY 1, 2 HAVING count(*) > 1
            ) t;
        """,
        "fcc_mismatch": """
            SELECT (SELECT count(*) FROM friend_connections_cache)
                 - (SELECT count(*) * 2 FROM friendships WHERE status = 'ACCEPTED' AND deleted = false);
        """,
        "fcc_asymmetric": """
            SELECT count(*) FROM friend_connections_cache a
            WHERE NOT EXISTS (
                SELECT 1 FROM friend_connections_cache b
                WHERE b.user_id = a.friend_id AND b.friend_id = a.user_id
            );
        """,
        "comment_depth_gt1": """
            SELECT count(*) FROM post_comments c
            JOIN post_comments p ON p.id = c.parent_id
            WHERE p.parent_id IS NOT NULL;
        """,
        "comment_wrong_post": """
            SELECT count(*) FROM post_comments c
            JOIN post_comments p ON p.id = c.parent_id
            WHERE p.post_id != c.post_id;
        """,
        "comment_before_post": """
            SELECT count(*) FROM post_comments c
            JOIN posts p ON p.id = c.post_id
            WHERE c.created_at <= p.created_at;
        """,
        "reply_before_parent": """
            SELECT count(*) FROM post_comments c
            JOIN post_comments p ON p.id = c.parent_id
            WHERE c.created_at <= p.created_at;
        """,
        "future_timestamps": """
            SELECT (SELECT count(*) FROM posts WHERE created_at > (NOW() AT TIME ZONE 'UTC'))
                 + (SELECT count(*) FROM post_comments WHERE created_at > (NOW() AT TIME ZONE 'UTC'))
                 + (SELECT count(*) FROM post_likes WHERE created_at > (NOW() AT TIME ZONE 'UTC'))
                 + (SELECT count(*) FROM direct_messages WHERE created_at > (NOW() AT TIME ZONE 'UTC'));
        """,
        "visibility_leak_comments": """
            SELECT count(*) FROM post_comments c
            JOIN posts p ON p.id = c.post_id
            WHERE c.user_id != p.user_id
              AND (
                  p.visibility = 'PRIVATE'
                  OR (p.visibility = 'FRIENDS_ONLY' AND NOT EXISTS (
                      SELECT 1 FROM friend_connections_cache fc
                      WHERE fc.user_id = p.user_id AND fc.friend_id = c.user_id
                  ))
              );
        """,
        "visibility_leak_likes": """
            SELECT count(*) FROM post_likes l
            JOIN posts p ON p.id = l.post_id
            WHERE l.user_id != p.user_id
              AND (
                  p.visibility = 'PRIVATE'
                  OR (p.visibility = 'FRIENDS_ONLY' AND NOT EXISTS (
                      SELECT 1 FROM friend_connections_cache fc
                      WHERE fc.user_id = p.user_id AND fc.friend_id = l.user_id
                  ))
              );
        """,
        "dm_non_friends": """
            SELECT count(*) FROM direct_messages dm
            WHERE NOT EXISTS (
                SELECT 1 FROM friend_connections_cache fc
                WHERE fc.user_id = dm.sender_id AND fc.friend_id = dm.recipient_id
            );
        """,
        "notif_self": "SELECT count(*) FROM notifications WHERE recipient_id = actor_id;",
        "stale_outbox": """
            SELECT (SELECT count(*) FROM outbox_events)
                 + (SELECT count(*) FROM user_outbox_events)
                 + (SELECT count(*) FROM friendship_outbox_events)
                 + (SELECT count(*) FROM post_outbox_events);
        """,
    }

    zero_expected = set(sql_checks.keys()) - {"users_regular_count", "users_admin_count"}
    for name, q in sql_checks.items():
        val = int(run_psql(q, fetch=True))
        if name == "users_regular_count":
            assert val == 26, f"SQL check {name}: expected 26, got {val}"
        elif name == "users_admin_count":
            assert val == 1, f"SQL check {name}: expected 1, got {val}"
        elif name in zero_expected:
            assert val == 0, f"SQL check FAILED — {name} = {val} (expected 0)"
    log_ok(f"PostgreSQL: Đạt {len(sql_checks)}/{len(sql_checks)} ràng buộc toàn vẹn (0 lỗi, 0 orphan, 0 lệch cache)!")

    # --- B. Elasticsearch Invariants ---
    _, es_u = http_json("GET", f"{es_url}/users/_count")
    _, es_p = http_json("GET", f"{es_url}/posts/_count")
    _, es_uv = http_json("POST", f"{es_url}/users/_count", body={"query": {"term": {"isVerified": True}}})
    db_posts = int(run_psql("SELECT count(*) FROM posts WHERE deleted = false;", fetch=True))
    db_verified = int(run_psql("SELECT count(*) FROM user_profiles WHERE role = 'ROLE_USER' AND is_verified = true;", fetch=True))
    assert es_u["count"] == 26, f"ES users count mismatch: {es_u['count']} != 26"
    assert es_p["count"] == db_posts, f"ES posts count mismatch: {es_p['count']} != {db_posts}"
    assert es_uv["count"] == db_verified, f"ES verified users mismatch: {es_uv['count']} != {db_verified}"
    log_ok(f"Elasticsearch: Khớp 1-1 ({es_u['count']} users, {es_uv['count']} verified, {es_p['count']} posts)!")

    # --- C. Live API Invariants ---
    # Đọc đồ thị thực từ Postgres làm ground truth (hỗ trợ cả --verify-only)
    raw_users = run_psql("SELECT id, username FROM users WHERE role = 'ROLE_USER' AND deleted = false;", fetch=True)
    id_to_uname: Dict[str, str] = {}
    uname_to_id: Dict[str, str] = {}
    for line in raw_users.splitlines():
        if not line.strip():
            continue
        uid, uname = line.split("|")
        id_to_uname[uid] = uname
        uname_to_id[uname] = uid

    adj: Dict[str, Set[str]] = defaultdict(set)
    raw_fs = run_psql("SELECT requester_id, receiver_id FROM friendships WHERE status = 'ACCEPTED' AND deleted = false;", fetch=True)
    for line in raw_fs.splitlines():
        if not line.strip():
            continue
        u1, u2 = line.split("|")
        adj[id_to_uname[u1]].add(id_to_uname[u2])
        adj[id_to_uname[u2]].add(id_to_uname[u1])

    def login(username: str, password: str) -> str:
        _, res = http_json("POST", f"{gateway_url}/api/v1/auth/login", body={"username": username, "password": password})
        return res["data"]["accessToken"]

    def api_get(path: str, token: str) -> Any:
        _, res = http_json("GET", f"{gateway_url}{path}", headers={"Authorization": f"Bearer {token}"})
        return res["data"]

    # 1. Kiểm tra đăng nhập Admin
    admin_token = login("admin", "Admin@123456")
    admin_users = api_get("/api/v1/admin/users?page=0&size=50", admin_token)
    assert admin_users["totalElements"] >= 26, f"Admin user list unexpected: {admin_users['totalElements']}"
    log_ok("Admin API: Đăng nhập admin / Admin@123456 & truy vấn /api/v1/admin/users thành công!")

    # 2. Kiểm tra chéo bạn bè & bạn chung qua REST API cho 4 tài khoản (100 cặp kiểm tra!)
    total_pairs_checked = 0
    kiet_token = ""
    for actor in ("kiettest", "linh_dan", "hoang_nam", "cristiano"):
        tok = login(actor, "Password123!")
        if actor == "kiettest":
            kiet_token = tok
        fc = api_get("/api/v1/friends/count", tok)
        fl = api_get("/api/v1/friends?page=0&size=50", tok)["content"]
        fl_names = {item["username"] for item in fl}
        assert None not in fl_names, f"Tồn tại bạn bè username=None cho {actor}!"
        assert fc == len(fl) == len(adj[actor]), (
            f"Lệch số bạn bè cho {actor}: api_count={fc}, api_list={len(fl)}, truth={len(adj[actor])}"
        )
        assert fl_names == adj[actor], f"Lệch danh sách bạn bè cho {actor}"

        # Kiểm tra mọi suggestion
        sugs = api_get("/api/v1/friends/suggestions?page=0&size=50", tok)["content"]
        for s in sugs:
            suname = s["username"]
            assert suname in uname_to_id and suname != "admin", f"Suggestion rác: {s}"
            truth_mutual = adj[actor] & adj[suname]
            assert s["mutualFriendsCount"] == len(truth_mutual), (
                f"Suggestion {actor}->{suname}: api={s['mutualFriendsCount']} != truth={len(truth_mutual)}"
            )

        # Kiểm tra TOÀN BỘ 25 user còn lại: /mutual/count == len(/mutual) == truth!
        for other, other_id in uname_to_id.items():
            if other == actor:
                continue
            truth_mutual = adj[actor] & adj[other]
            mc = api_get(f"/api/v1/friends/{other_id}/mutual/count", tok)
            ml = api_get(f"/api/v1/friends/{other_id}/mutual?page=0&size=50", tok)["content"]
            ml_names = {item["username"] for item in ml}
            assert mc == len(ml) == len(truth_mutual), (
                f"LỆCH BẠN CHUNG {actor} <-> {other}: count={mc}, list={len(ml)}, truth={len(truth_mutual)}"
            )
            assert ml_names == truth_mutual, f"Lệch danh sách bạn chung {actor} <-> {other}"
            total_pairs_checked += 1

    log_ok(f"Mutual Friends API: Khớp tuyệt đối 100% ({total_pairs_checked}/{total_pairs_checked} cặp kiểm tra trực tiếp)!")

    # 3. Kiểm tra phân trang Keyset Cursor trên Newsfeed của kiettest
    seen_feed_ids: List[str] = []
    cursor: Optional[str] = None
    for _ in range(15):
        qs = f"?size=10&cursor={urllib.parse.quote(cursor)}" if cursor else "?size=10"
        page = api_get(f"/api/v1/posts/feed{qs}", kiet_token)
        items = page.get("content", [])
        for it in items:
            seen_feed_ids.append(it["id"])
        if not page.get("hasMore") or not page.get("nextCursor"):
            break
        cursor = page["nextCursor"]

    assert len(seen_feed_ids) == len(set(seen_feed_ids)), "Phân trang Newsfeed bị trùng bài viết!"
    expected_visible_kiet = int(run_psql(f"""
        SELECT count(*) FROM posts p
        WHERE p.deleted = false
          AND (
              p.user_id = {sql_str(uname_to_id['kiettest'])}
              OR p.visibility = 'PUBLIC'
              OR (p.visibility = 'FRIENDS_ONLY' AND EXISTS (
                  SELECT 1 FROM friend_connections_cache fc
                  WHERE fc.user_id = {sql_str(uname_to_id['kiettest'])} AND fc.friend_id = p.user_id
              ))
          );
    """, fetch=True))
    assert len(seen_feed_ids) == expected_visible_kiet, (
        f"Feed count mismatch: API walked {len(seen_feed_ids)} != DB expected {expected_visible_kiet}"
    )
    log_ok(f"Newsfeed Keyset Pagination: Duyệt đủ {len(seen_feed_ids)}/{expected_visible_kiet} bài viết, 0 trùng lặp!")

    # 4. Kiểm tra Search API (Users & Posts)
    sr_vn = api_get("/api/v1/search/users?q=" + urllib.parse.quote("Nguyễn") + "&page=0&size=20", kiet_token)["content"]
    sr_celeb = api_get("/api/v1/search/users?q=Cristiano&page=0&size=10", kiet_token)["content"]
    sr_post = api_get("/api/v1/search/posts?q=Orbi&page=0&size=20", kiet_token)["content"]
    assert len(sr_vn) >= 2, f"Search 'Nguyễn' trả về quá ít: {len(sr_vn)}"
    assert any(u["username"] == "cristiano" and u["isVerified"] for u in sr_celeb), "Không tìm thấy Cristiano tích xanh!"
    assert len(sr_post) >= 3, f"Search posts 'Orbi' quá ít: {len(sr_post)}"
    log_ok(f"Search API: 'Nguyễn'={len(sr_vn)} users, 'Cristiano'=verified OK, 'Orbi'={len(sr_post)} posts!")

    # 5. Kiểm tra pending requests & unread notifications & conversations của kiettest
    pend_cnt = api_get("/api/v1/friends/requests/pending/count", kiet_token)
    pend_list = api_get("/api/v1/friends/requests/pending?page=0&size=20", kiet_token)["content"]
    sent_list = api_get("/api/v1/friends/requests/sent?page=0&size=20", kiet_token)["content"]
    assert pend_cnt == len(pend_list) == 4
    assert len(sent_list) == 2
    log_ok(f"Friendship queues (kiettest): 10 bạn bè · {pend_cnt} lời mời đến · {len(sent_list)} lời mời đã gửi · 9 gợi ý!")

    if dataset is not None:
        print(f"\n{Colors.BOLD}📊 Bảng tổng hợp bạn chung chính xác của @kiettest:{Colors.END}")
        for grp_label, names in [
            ("Lời mời đến (PENDING)", ["duc_anh", "trung_kien", "phuong_thao", "elonmusk"]),
            ("Lời mời đã gửi (SENT)", ["quang_vinh", "leomessi"]),
            ("Gợi ý kết bạn (SUGGEST)", ["gia_huy", "mai_phuong", "thanh_truc", "anh_tuan", "emmawatson", "jennierubyjane", "nhat_minh", "bao_ngoc", "van_hung"]),
        ]:
            print(f"  {Colors.CYAN}{grp_label}:{Colors.END}")
            for nm in names:
                m = sorted(adj["kiettest"] & adj[nm])
                badge = " ✓" if dataset.users[nm]["is_verified"] else ""
                print(f"    - @{nm:<15} ({dataset.users[nm]['full_name']}{badge}): {len(m)} bạn chung -> {m}")


def print_summary(dataset: SeedDataset) -> None:
    accepted_cnt = sum(1 for f in dataset.friendships if f["status"] == "ACCEPTED")
    pending_cnt = sum(1 for f in dataset.friendships if f["status"] == "PENDING")
    root_cmt = sum(1 for c in dataset.comments if c["parent_id"] is None)
    reply_cmt = sum(1 for c in dataset.comments if c["parent_id"] is not None)
    verified_cnt = sum(1 for u in dataset.users.values() if u["is_verified"])
    vis_counts = defaultdict(int)
    for p in dataset.posts_ordered:
        vis_counts[p["visibility"]] += 1

    print(f"\n{Colors.BOLD}{Colors.GREEN}=================================================================={Colors.END}")
    print(f"{Colors.BOLD}{Colors.GREEN}🎉 ORBI DATABASE SEED & VERIFICATION HOÀN TẤT 100%!{Colors.END}")
    print(f"{Colors.BOLD}{Colors.GREEN}=================================================================={Colors.END}")
    print(f"  👤 Người dùng      : {len(dataset.users)} (20 tên Việt + 6 người nổi tiếng) + 1 Admin hệ thống")
    print(f"  ✓  Tích xanh       : {verified_cnt} tài khoản (khớp {len(dataset.payment_orders)} payment_orders SUCCESS)")
    print(f"  🤝 Quan hệ bạn bè  : {accepted_cnt} ACCEPTED ({accepted_cnt * 2} cache rows) · {pending_cnt} PENDING")
    print(f"  📝 Bài viết        : {len(dataset.posts_ordered)} (PUBLIC={vis_counts['PUBLIC']}, FRIENDS_ONLY={vis_counts['FRIENDS_ONLY']}, PRIVATE={vis_counts['PRIVATE']})")
    print(f"  💬 Bình luận       : {len(dataset.comments)} ({root_cmt} bình luận gốc + {reply_cmt} phản hồi 1 cấp)")
    print(f"  ❤️  Lượt thích      : {len(dataset.post_likes)} post likes · {len(dataset.comment_likes)} comment likes")
    print(f"  ✉️  Tin nhắn 1-1    : {len(dataset.direct_messages)} tin nhắn")
    print(f"  🔔 Thông báo       : {len(dataset.notifications)} thông báo")
    print(f"{Colors.DIM}------------------------------------------------------------------{Colors.END}")
    print(f"  🔑 Tài khoản demo  : {Colors.CYAN}kiettest / Password123!{Colors.END} (mọi user đều dùng Password123!)")
    print(f"  🛡️  Tài khoản admin : {Colors.CYAN}admin / Admin@123456{Colors.END}")
    print(f"  🌐 Frontend URL    : {Colors.CYAN}http://localhost:3000{Colors.END}")
    print(f"{Colors.BOLD}{Colors.GREEN}=================================================================={Colors.END}\n")


def main() -> int:
    parser = argparse.ArgumentParser(description="Orbi — Clean, Atomic, Self-Verifying Database Seeder")
    parser.add_argument("--clean", action="store_true", help="Xóa sạch dữ liệu cũ và nạp lại từ đầu (mặc định khi không truyền --verify-only)")
    parser.add_argument("--gateway", default=DEFAULT_GATEWAY_URL, help=f"URL API Gateway (mặc định: {DEFAULT_GATEWAY_URL})")
    parser.add_argument("--es-url", default=ES_URL, help=f"URL Elasticsearch (mặc định: {ES_URL})")
    parser.add_argument("--no-verify", action="store_true", help="Bỏ qua bước verify qua SQL/ES/API")
    parser.add_argument("--verify-only", action="store_true", help="Chỉ chạy kiểm chứng dữ liệu hiện tại, không ghi DB")
    args = parser.parse_args()

    gateway_url = args.gateway.rstrip("/")
    es_url = args.es_url.rstrip("/")

    if args.verify_only:
        verify_all(None, es_url, gateway_url)
        return 0

    print(f"\n{Colors.BOLD}{Colors.HEADER}=================================================================={Colors.END}")
    print(f"{Colors.BOLD}{Colors.HEADER}   Orbi — Clean Atomic Database Seeder (v3 — Zero Drift){Colors.END}")
    print(f"{Colors.BOLD}{Colors.HEADER}=================================================================={Colors.END}\n")

    log_info("Bước 1/4: Khởi tạo & kiểm chứng toán học toàn bộ dữ liệu mẫu (Pre-flight)...")
    now_utc = dt.datetime.now(dt.timezone.utc)
    dataset = SeedDataset(now_utc)
    log_ok(
        f"Pre-flight OK: {len(dataset.users)} users, {len(dataset.friendships)} edges, "
        f"{len(dataset.posts_ordered)} posts, {len(dataset.comments)} comments, "
        f"{len(dataset.post_likes)} post_likes, {len(dataset.comment_likes)} comment_likes!"
    )

    log_info("Bước 2/4: Xóa sạch dữ liệu cũ & nạp mới nguyên tử (1 PostgreSQL Transaction)...")
    sql_script = dataset.generate_sql()
    run_psql(sql_script)
    log_ok("PostgreSQL: Đã xóa sạch dữ liệu cũ và COMMIT toàn bộ dữ liệu mới an toàn!")

    log_info("Bước 3/4: Xây dựng lại chỉ mục Elasticsearch (users & posts)...")
    rebuild_elasticsearch(dataset, es_url)
    log_ok(f"Elasticsearch: Đã bulk index {len(dataset.users)} users & {len(dataset.posts_ordered)} posts (refresh=true)!")

    log_info("Bước 4/4: Xóa sạch Redis cache (FLUSHALL) để tránh dữ liệu tồn đọng...")
    flush_redis()
    log_ok("Redis: FLUSHALL thành công!")

    if not args.no_verify:
        verify_all(dataset, es_url, gateway_url)

    print_summary(dataset)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        log_err(f"Seeder thất bại: {exc}")
        sys.exit(1)
