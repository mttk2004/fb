#!/usr/bin/env bash
# ==============================================================================
# Script sao lưu PostgreSQL tự động hằng ngày (dùng với crontab trên VPS)
# Ví dụ crontab (chạy 02:00 sáng mỗi ngày):
#   0 2 * * * /path/to/fb/backend/scripts/backup-postgres.sh >> /var/log/fb-backup.log 2>&1
# ==============================================================================
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/facebook-mini}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
CONTAINER_NAME="${CONTAINER_NAME:-fb_mini_postgres}"
POSTGRES_USER="${POSTGRES_USER:-fb_admin}"
POSTGRES_DB="${POSTGRES_DB:-facebook_mini_db}"

mkdir -p "${BACKUP_DIR}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_FILE="${BACKUP_DIR}/${POSTGRES_DB}_${TIMESTAMP}.sql.gz"

echo "[$(date -Iseconds)] Bắt đầu backup database '${POSTGRES_DB}'..."
docker exec "${CONTAINER_NAME}" pg_dump -U "${POSTGRES_USER}" "${POSTGRES_DB}" | gzip > "${BACKUP_FILE}"

echo "[$(date -Iseconds)] Đã lưu bản sao lưu tại: ${BACKUP_FILE} ($(du -h "${BACKUP_FILE}" | cut -f1))"

# Dọn dẹp các bản backup cũ quá RETENTION_DAYS ngày
find "${BACKUP_DIR}" -type f -name "*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete
echo "[$(date -Iseconds)] Hoàn tất dọn dẹp các bản sao lưu cũ hơn ${RETENTION_DAYS} ngày."
