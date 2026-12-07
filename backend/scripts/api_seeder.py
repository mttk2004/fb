#!/usr/bin/env python3
"""
Orbi — Database Seeder Entrypoint (Backward-Compatible Wrapper)
===============================================================
Trước đây tồn tại song song 2 file seeder (`seed_data.py` và `api_seeder.py`)
dẫn đến lệch UUID, lệch username, sót cạnh bạn chung và tràn bản ghi cache mồ côi.

Từ bản v3, toàn bộ logic seed nguyên tử + kiểm chứng tự động được hợp nhất
tại `seed_data.py` (Single Source of Truth). File này giữ nguyên giao diện CLI
(`--gateway`, `--clean`, `--no-verify`, `--verify-only`) để tương thích với
tài liệu và script cũ.
"""

import sys
from seed_data import main

if __name__ == "__main__":
    sys.exit(main())
