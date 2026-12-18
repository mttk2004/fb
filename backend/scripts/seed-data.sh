#!/usr/bin/env bash
set -e

# Script nạp dữ liệu mẫu (Clean Atomic Seeding) cho Orbi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if [ -f "$ROOT_DIR/.env" ]; then
    set -a
    # shellcheck disable=SC1091
    source "$ROOT_DIR/.env"
    set +a
fi

echo "========================================================"
echo "   Orbi — Tự động làm sạch & nạp dữ liệu mẫu (v3)       "
echo "========================================================"

if ! docker info >/dev/null 2>&1; then
    echo "❌ Docker daemon chưa chạy. Vui lòng bật Docker service trước!"
    exit 1
fi

PG_CONTAINER="orbi_postgres"
if [ "$(docker ps -q -f name=$PG_CONTAINER)" = "" ]; then
    echo "⚠️ Container $PG_CONTAINER chưa chạy. Đang khởi động hạ tầng..."
    if [ -f "$ROOT_DIR/.env" ]; then
        docker compose -f "$ROOT_DIR/docker/docker-compose.prod.yml" --env-file "$ROOT_DIR/.env" up -d postgres redis elasticsearch
    else
        docker compose -f "$ROOT_DIR/docker/docker-compose.yml" up -d postgres redis elasticsearch
    fi
fi

echo "⏳ Đang kiểm tra kết nối PostgreSQL..."
until docker exec "$PG_CONTAINER" pg_isready -U "${POSTGRES_USER:-kiet}" -d "${POSTGRES_DB:-orbi_db}" >/dev/null 2>&1; do
    sleep 2
done
echo "✅ PostgreSQL đã sẵn sàng!"

if ! command -v python3 &>/dev/null; then
    echo "❌ python3 chưa được cài đặt trên máy host."
    exit 1
fi

echo "⏳ Đang kiểm tra API Gateway (http://localhost:8080)..."
for _ in {1..30}; do
    if curl -s -f http://localhost:8080/actuator/health >/dev/null 2>&1 || curl -s http://localhost:8080 >/dev/null 2>&1; then
        break
    fi
    sleep 2
done

echo "🌱 Đang chạy Orbi Clean Atomic Seeder..."
python3 "$SCRIPT_DIR/seed_data.py" --clean "$@"
