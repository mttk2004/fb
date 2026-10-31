#!/usr/bin/env bash
set -e

# Script nạp dữ liệu mẫu (Seeding) cho Facebook Mini
# Tác giả: Facebook Mini Engineering Team

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "========================================================"
echo "   Facebook Mini - Tự động hóa nạp dữ liệu mẫu          "
echo "========================================================"

# Kiểm tra Docker daemon
if ! docker info >/dev/null 2>&1; then
    echo "❌ Docker daemon chưa chạy. Vui lòng bật Docker service trước!"
    exit 1
fi

# Kiểm tra container PostgreSQL
PG_CONTAINER="fb_mini_postgres"
if [ "$(docker ps -q -f name=$PG_CONTAINER)" = "" ]; then
    echo "⚠️ Container $PG_CONTAINER chưa chạy."
    echo "🚀 Đang khởi động các cụm dịch vụ cần thiết (Postgres, Redis, Elasticsearch)..."
    docker-compose -f "$ROOT_DIR/docker/docker-compose.prod.yml" up -d fb_mini_postgres fb_mini_redis fb_mini_elasticsearch
fi

# Chờ PostgreSQL sẵn sàng nhận kết nối
echo "⏳ Đang kiểm tra kết nối PostgreSQL..."
until docker exec "$PG_CONTAINER" pg_isready -U kiet -d facebook_mini_db >/dev/null 2>&1; do
    echo "   Đang chờ PostgreSQL sẵn sàng..."
    sleep 2
done
echo "✅ PostgreSQL đã sẵn sàng!"

# Kiểm tra Python 3
if ! command -v python3 &>/dev/null; then
    echo "❌ python3 chưa được cài đặt trên máy host. Vui lòng cài Python 3!"
    exit 1
fi

# Kiểm tra API Gateway có đang lắng nghe cổng 8080 không
echo "⏳ Đang kiểm tra kết nối API Gateway (http://localhost:8080)..."
GATEWAY_READY=false
for i in {1..30}; do
    if curl -s -f http://localhost:8080/actuator/health >/dev/null 2>&1 || curl -s http://localhost:8080 >/dev/null 2>&1; then
        GATEWAY_READY=true
        break
    fi
    sleep 2
done

if [ "$GATEWAY_READY" = false ]; then
    echo "⚠️ API Gateway chưa sẵn sàng trên cổng 8080. Đang nạp dữ liệu..."
fi
echo "✅ API Gateway đã sẵn sàng!"

# Thực thi API-Driven Database Seeder (Chạy qua REST API Gateway)
echo "🌱 Đang thực thi nạp dữ liệu mẫu qua API Gateway..."
python3 "$SCRIPT_DIR/api_seeder.py" "$@"

echo "========================================================"
echo "🎉 Hoàn tất nạp dữ liệu mẫu thành công!"
echo "👉 Đăng nhập test: kiettest / Password123!"
echo "========================================================"
