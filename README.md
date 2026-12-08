# Orbi — Event-Driven Microservices Social Network

[![CI](https://github.com/mttk2004/fb/actions/workflows/ci.yml/badge.svg)](https://github.com/mttk2004/fb/actions/workflows/ci.yml)
![Java](https://img.shields.io/badge/Java-21%20(Virtual%20Threads)-ED8B00?logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.3.0-6DB33F?logo=springboot&logoColor=white)
![React](https://img.shields.io/badge/React-18%20%2B%20TypeScript-61DAFB?logo=react&logoColor=black)
![Docker](https://img.shields.io/badge/Docker-Compose%20(13%20Containers)-2496ED?logo=docker&logoColor=white)
![Tests](https://img.shields.io/badge/Automated%20Tests-582%20Passing-brightgreen)

A full-stack, production-hardened social network platform built with an **Event-Driven Microservices Architecture** (Java 21 + Spring Boot 3.3 + Spring Cloud Gateway + Apache Kafka + PostgreSQL + Redis + Elasticsearch + MinIO) and a modern **React 18 + TypeScript + TailwindCSS** SPA frontend.

* **Live Demo:** [https://orbi.tuankiet.uk](https://orbi.tuankiet.uk) *(Cloudflare Workers + Hetzner VPS + Caddy Auto-HTTPS)*
* **Backend Standalone Repo:** [mttk2004/facebook-mini](https://github.com/mttk2004/facebook-mini)

---

## System Architecture

```mermaid
flowchart TB
    Client["Browser / Mobile SPA (React 18 + Vite + Cloudflare Workers)"]
    Proxy["Caddy Reverse Proxy (Auto HTTPS & WSS)"]
    GW["API Gateway :8080 (Spring Cloud Gateway + JWT + Redis Rate Limiter)"]

    Client -->|"HTTPS / WSS"| Proxy
    Proxy --> GW

    subgraph Microservices["Spring Boot 3.3 Microservices (Java 21 Virtual Threads)"]
        Auth["auth-service :8081"]
        User["user-service :8082"]
        Friend["friendship-service :8083"]
        Post["post-service :8084"]
        Media["media-service :8085"]
        Notif["notification-service :8086 (STOMP WS + Chat)"]
        Search["search-service :8087"]
    end

    GW --> Auth
    GW --> User
    GW --> Friend
    GW --> Post
    GW --> Media
    GW --> Notif
    GW --> Search

    subgraph Infra["Data & Messaging Infrastructure (Private Docker Network)"]
        PG[("PostgreSQL 16 (Flyway)")]
        Redis[("Redis 7.2 (Cache, Locks, Rate Limit, Token Blacklist)")]
        Kafka[["Apache Kafka (KRaft Event Bus)"]]
        ES[("Elasticsearch 8.12 (Full-Text Search)")]
        MinIO[("MinIO (S3-Compatible Object Storage)")]
    end

    Auth --> PG
    Auth --> Redis
    Auth --> Kafka
    User --> PG
    User --> Redis
    User --> Kafka
    Friend --> PG
    Friend --> Kafka
    Post --> PG
    Post --> Redis
    Post --> Kafka
    Notif --> PG
    Notif --> Redis
    Notif --> Kafka
    Media --> MinIO
    Search --> ES
    Search --> Kafka
```

---

## Key Engineering Highlights

* **Zero-Trust Defense-in-Depth:** Every request is authenticated & rate-limited at `api-gateway` (Redis Token Bucket). Downstream services enforce `X-Internal-Secret` via `InternalSecurityInterceptor` to prevent direct gateway-bypass attacks.
* **Refresh Token Rotation (RTR) & Frontend Concurrency Mutex:** Short-lived JWT Access Tokens (15m) + Redis-backed Refresh Tokens (7d) with immediate logout revocation (`blacklist`), paired with a deadlock-free Axios request-queue mutex and dynamic WebSocket STOMP `beforeConnect` token refresh.
* **Transactional Outbox Pattern & CQRS Event Sync:** Domain mutations atomically write to PostgreSQL + Outbox tables before publishing to Kafka, keeping Elasticsearch indexes, `user_profiles_cache`, and `blocked_connections_cache` eventually consistent and idempotent.
* **High-Performance Newsfeed & Discovery:** Keyset **Cursor Pagination** backed by **Snowflake 64-bit IDs**, **Auto Infinite Scroll** (`IntersectionObserver`), **Versioned Redis Feed Caching** (O(1) invalidation via atomic `INCR`), clickable Unicode `#hashtags` / `@mentions`, and Redis-cached **Trending Hashtags** with real-time mutual block filtering (`BLOCKED_MUTUAL`).
* **Secure Media Pipeline:** S3-compatible uploads via AWS SDK v2 to MinIO with **binary Magic-Byte verification** (prevents MIME spoofing) and read-only HTTPS CDN proxying.
* **Real-Time Messaging & Notifications:** Authenticated STOMP over WebSocket (`/ws/notifications`) with topic-level authorization (prevents eavesdropping other users' channels) and watermark-based conversation soft-delete.
* **Admin Moderation & VNPay Integration:** Role-based Admin Dashboard (`ROLE_ADMIN`) with account lock/unlock synced immediately to Redis + `auth-service` + Elasticsearch, content moderation, and VNPay verified-badge payment flow.

---

## Services Overview

| Module | Port | Responsibility | Unit Tests |
| :--- | :---: | :--- | :---: |
| `common-lib` | — | Shared JWT, Snowflake ID, Zero-Trust Interceptor, Global Exception Handler, DTOs | 42 |
| `api-gateway` | `8080` | Routing, JWT Auth Filter, Admin Read-Only & Internal Path Guards, Rate Limiting | 67 |
| `auth-service` | `8081` | Registration + Email OTP, Login, Google OAuth2 (GIS), RTR Refresh, Password Reset | 74 |
| `user-service` | `8082` | Profiles, Privacy Batch Lookup, Admin Panel APIs, VNPay Payment Orders | 72 |
| `friendship-service` | `8083` | Friend Requests, Mutual Friends, Suggestions, Bidirectional Blocking (`BLOCKED_MUTUAL`) | 46 |
| `post-service` | `8084` | Posts, Nested Comments, Likes, Cursor Newsfeed, Trending Hashtags, Redis Cache | 106 |
| `media-service` | `8085` | S3/MinIO Multi-file Upload, Presigned URLs, Strict Magic-Byte Validation | 22 |
| `notification-service` | `8086` | Real-time Notifications (Kafka + STOMP WS) & 1-on-1 Direct Chat | 38 |
| `search-service` | `8087` | Elasticsearch User & Post Full-Text Search (hashtags, suspended & blocked filters) | 22 |
| `frontend` | `3000` | React 18, TypeScript, TanStack Query v5, Zustand, TailwindCSS, Vitest + RTL | 93 |
| **Total** | | **10 Modules · 582 Automated Tests · 100% Passing** | **582** |

---

## Testing & Code Coverage

Continuous Integration runs automatically on every push and pull request via [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

```bash
# Run all 489 Backend tests & generate JaCoCo HTML/XML coverage reports (87.6% Line / 73.9% Branch)
cd backend
./mvnw test
# Reports: backend/<service>/target/site/jacoco/index.html

# Run all 93 Frontend Vitest tests with V8 coverage & TypeScript production build
cd frontend
npm run test:coverage
npm run build
```

---

## Quick Start (Local Development)

### 1. Start Infrastructure (PostgreSQL, Redis, Kafka, MinIO, Elasticsearch)
```bash
cd backend
cp .env.example .env
docker compose -f docker/docker-compose.yml up -d
```

### 2. Build & Run Backend Microservices
```bash
cd backend
./mvnw clean package -DskipTests
docker compose -f docker/docker-compose.prod.yml up -d --build
```

### 3. Run Frontend Dev Server
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
# App available at http://localhost:3000
```

### 4. Seed Realistic Sample Data (Optional)
Seeds 9 users, 20 friendship edges, 11 Snowflake-ID posts, nested comments, and likes 100% through the live API Gateway:
```bash
python3 backend/scripts/api_seeder.py --gateway http://localhost:8080
```

---

## Production Deployment

Production configs are hardened out-of-the-box under [`backend/docker/`](backend/docker/):
* **Frontend:** Deployed on **Cloudflare Workers (Static Assets)** via [`frontend/wrangler.jsonc`](frontend/wrangler.jsonc).
* **Backend:** Deployed on a single **8 GB RAM Ubuntu VPS** with [`docker-compose.prod.yml`](backend/docker/docker-compose.prod.yml) (internal-only infra ports, Redis auth, JVM memory limits), [`Caddyfile`](backend/docker/Caddyfile) (Auto-HTTPS + WSS), and nightly PostgreSQL backups via [`backup-postgres.sh`](backend/scripts/backup-postgres.sh).

---

## Author

**Mai Tran Tuan Kiet** — Built as a flagship Full-Stack & Distributed Systems portfolio project.
