# Olivia Market — Architecture (source of truth for all teams)

Multi-vendor marketplace for olives, olive oil and related products (tapenades, soaps, wood ware, gift boxes).
Target: 10,000+ concurrent users, horizontally scalable, load-balanced, stateless app tier.

## Monorepo layout (npm workspaces) — folder OWNERSHIP

| Path | Owner agent | Contents |
|---|---|---|
| `packages/design-tokens/` | UI/UX | Design tokens (TS + CSS vars) + Tailwind preset |
| `docs/design/` | UI/UX | Design system spec, page wireframes, user flows |
| `apps/api/` | Backend | Fastify + TypeScript + Prisma REST API |
| `apps/web/` | Frontend | Next.js 15 (App Router, TS, Tailwind) — storefront, vendor portal, admin |
| `infra/docker/`, `docker-compose*.yml`, `infra/nginx/` | DevOps | Local/prod-like stack with NGINX load balancer |
| `infra/k8s/`, `infra/terraform/` | DevOps | Kubernetes (HPA) + AWS Terraform |
| `.github/`, `tests/load/` | CI/CD | GitHub Actions pipelines, k6 load tests |
| `docs/` (root files) | Lead (me) | This file, API contract |

Agents must NOT edit folders they don't own. Root `package.json` is owned by the Lead; ask (in your final report) for changes.

## Tech stack
- **Web**: Next.js 15, React 19, TypeScript, Tailwind CSS, TanStack Query, Zustand (cart UI state), react-hook-form + zod. ISR/SSG for catalog pages, `output: "standalone"` for Docker.
- **API**: Node 22 LTS, Fastify 5, TypeScript, Prisma ORM, PostgreSQL 16, Redis 7 (cache, rate-limit, BullMQ queues), zod validation, pino logging, OpenAPI via @fastify/swagger at `/api/docs`.
- **Payments**: Stripe (PaymentIntents + Stripe Connect Express for vendor payouts). Mock mode when `STRIPE_SECRET_KEY` unset.
- **Storage**: S3-compatible (MinIO locally, S3 + CloudFront in prod) with presigned uploads.
- **Email**: SMTP (MailHog locally) via BullMQ worker.
- **Search**: PostgreSQL full-text search + pg_trgm (tsvector column on Product).

## Scalability design
- Stateless API & web containers (JWT auth, no in-memory sessions) → scale horizontally.
- NGINX (local) / AWS ALB (prod) load balancing, least_conn, health checks, keepalive, gzip, static caching.
- Redis cache-aside for catalog/listing/product reads (TTL 60–300s, invalidated on writes); Redis-backed rate limiting (shared across replicas).
- PostgreSQL: connection pooling via PgBouncer, read replica support (`DATABASE_READ_URL`), proper indexes.
- Background jobs (emails, order fan-out to vendors, payouts, image processing) in a separate `worker` process (same API image, different entrypoint).
- CDN for static assets & product images. Next.js ISR for product/category pages.
- K8s HPA: api 3→30 replicas, web 3→20 replicas on CPU/RPS.
- Health endpoints: `GET /health/live`, `GET /health/ready` (checks DB + Redis).

## Ports & env (local)
- web: 3000, api: 4000, nginx LB: 80, postgres: 5432, pgbouncer: 6432, redis: 6379, minio: 9000/9001, mailhog: 1025/8025
- Through NGINX: `/` → web, `/api/` → api (no path rewrite — API serves under `/api/v1`).
- Web env: `NEXT_PUBLIC_API_URL` (default `/api/v1` in browser), `API_INTERNAL_URL` (server-side, e.g. `http://api:4000/api/v1`).
- API env: `DATABASE_URL`, `DATABASE_READ_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_PUBLIC_URL`, `SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM`, `WEB_URL`, `PORT=4000`, `NODE_ENV`, `PLATFORM_COMMISSION_PCT=10`.

## Roles
- `CUSTOMER` — browse, cart, checkout, orders, reviews, wishlist, addresses.
- `VENDOR` — a user that owns a `Vendor` store. Vendor onboarding: sign up → create store profile → (Stripe Connect onboarding) → admin approval → can publish products. Manages products, inventory, orders (own items only), shipping settings, coupons, payouts, analytics.
- `ADMIN` — approve/suspend vendors, manage categories, moderate reviews/products, view all orders, platform settings, commission, reports.

## Docker images
- `apps/api/Dockerfile` (multi-stage, node:22-alpine, non-root) — entrypoints: `node dist/server.js` (api), `node dist/worker.js` (worker), `npx prisma migrate deploy` (migrate job).
- `apps/web/Dockerfile` (multi-stage, Next standalone, non-root) — `node server.js`.
