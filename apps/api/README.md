# @olivia/api

REST API for **Olivia Market** — Fastify 5 + TypeScript + Prisma (PostgreSQL 16) + Redis 7 (cache, rate limits, BullMQ).
Implements `docs/API_CONTRACT.md` under `/api/v1`. OpenAPI UI is served at **`/api/docs`** (JSON at `/api/docs/json`).

## Quick start

```bash
cp apps/api/.env.example apps/api/.env       # adjust DATABASE_URL / REDIS_URL
npm install                                   # from repo root (workspaces); runs prisma generate
npm run db:deploy -w @olivia/api              # apply migrations (uses DIRECT_URL)
npm run db:seed   -w @olivia/api              # idempotent seed (safe to run on every deploy)
npm run dev       -w @olivia/api              # API on :4000 (tsx watch)
npm run dev:worker -w @olivia/api             # BullMQ worker
```

Seed accounts: `admin@olivia.test / Admin123!`, `vendor@olivia.test / Vendor123!` (store "Kalamata Groves"),
`customer@olivia.test / Customer123!`. Five more vendors (one PENDING), 8 categories, 48 products, coupons
`WELCOME10` (platform 10%, min $20) and `KALAMATA5` (vendor $5 off, min $30).

## Scripts

| script | what |
|---|---|
| `dev` / `dev:worker` | tsx watch |
| `build` | `tsc` → `dist/` (`dist/server.js`, `dist/worker.js`, `dist/seed.js`) |
| `start` / `start:worker` | run compiled API / worker |
| `test` | vitest unit + route tests (no DB needed; Prisma/Redis are faked). `npm test -- --coverage` for v8 coverage |
| `test:integration` | migrate + seed + DB-backed tests in `tests/integration` (needs real Postgres + Redis) |
| `lint` / `typecheck` | eslint (flat config) / `tsc --noEmit` |
| `db:migrate` | `prisma migrate dev` (local schema changes) |
| `db:deploy` | `prisma migrate deploy` |
| `db:seed` | idempotent seed (tsx from source in dev, `dist/seed.js` in the runtime image) |
| `prisma:generate` | generate Prisma client |

## Layout

```
src/
  server.ts        entry (listen + graceful shutdown)      worker.ts  BullMQ worker entry
  app.ts           buildApp({ config, deps }) — used by tests
  config.ts        env validation (zod)
  lib/             deps (Prisma write/read clients, Redis, Stripe), cache, queues, redis, http helpers, errors
  plugins/         auth (requireAuth / requireRole / optionalAuth), metrics (prom-client)
  modules/         auth, users (me/addresses/wishlist), catalog, cart, checkout (pricing.ts = pure pricing),
                   orders, vendor, admin, uploads, webhooks, notifications (+ email templates), health
  jobs/            worker handlers: rating recalculation, weekly payouts
  seed.ts          idempotent seed (prisma/seed.ts is a thin wrapper)
prisma/            schema.prisma, migrations/
```

## Key behaviours

- **Errors**: always `{ "error": { "code", "message", "details"? } }`. Validation → `400 VALIDATION_ERROR`; out of stock → `409 OUT_OF_STOCK`.
- **Auth**: scrypt password hashing (libuv threadpool, non-blocking). JWT access token (15 min, HS256). Opaque refresh
  token in `refresh_token` cookie (httpOnly, SameSite=Lax, path `/api/v1/auth`, 30 days), stored **hashed**, rotated on every
  refresh with **reuse detection** (replaying a rotated token revokes the whole family). `Secure` flag: `COOKIE_SECURE`
  (defaults to true only when `NODE_ENV=production`, so local http works).
- **Cart**: guests send `x-cart-session: <uuid>`; on login/register with that header (or `POST /cart/merge`) the guest cart merges into the user cart.
- **Checkout**: prices recomputed server-side; coupons (platform or vendor-scoped); flat shipping per vendor with free-shipping threshold;
  tax rate; order split into `VendorOrder`s with commission (`vendor.commissionPct ?? PLATFORM_COMMISSION_PCT`). Stock is reserved with a
  conditional `UPDATE … WHERE stock >= qty` inside the order transaction (no overselling under concurrency — verified with 8 concurrent
  buyers for 3 units), released on cancel / payment failure / expiry (`PENDING_PAYMENT` older than `PENDING_ORDER_TTL_MIN`, worker job).
  Supports an `Idempotency-Key` header. Without `STRIPE_SECRET_KEY` the API is in **mock mode**: `POST /checkout` returns `mockPayment: true`
  and `POST /checkout/mock-confirm/:orderId` marks it paid. With Stripe: PaymentIntent (idempotency key per order) + signed webhook.
- **Stripe Connect** Express onboarding (`/vendor/stripe/onboard`), weekly payouts as transfers (mocked in mock mode).
- **Caching**: Redis cache-aside for categories, product lists/detail, reviews, vendors, suggestions (TTL 60–300 s) with namespace
  versioning (O(1) invalidation on vendor/admin writes; every key has a TTL because Redis runs `noeviction`), in-process single-flight,
  and `ETag` + `Cache-Control: public` on public GETs (304 on `If-None-Match`).
- **Search**: generated `tsvector` column (title A, origin+tags B, description C) with GIN index + `pg_trgm` (`<%` word similarity) for typo tolerance.
- **Read/write split**: catalog reads use `DATABASE_READ_URL` (falls back to `DATABASE_URL`).
- **Ops**: `/health/live`, `/health/ready` (DB + Redis), `/api/v1/health`; Prometheus `/metrics` (`http_request_duration_seconds{method,route,status_code}` + default Node metrics);
  helmet, CORS (`WEB_URL`, credentials), compression, Redis-backed rate limiting (`RATE_LIMIT_MAX`/`RATE_LIMIT_WINDOW`, stricter
  `AUTH_RATE_LIMIT_MAX` on auth routes), `@fastify/under-pressure` load shedding (503 + Retry-After), `trustProxy` (`TRUST_PROXY`),
  keep-alive 72 s (> ALB idle timeout), graceful SIGTERM drain (API + worker, `SHUTDOWN_TIMEOUT_MS`).
- **Redis**: `rediss://` → TLS; `REDIS_CLUSTER=true` → ioredis Cluster. BullMQ uses hash-tagged prefix `{olivia}`.
- **S3**: presigned PUT (`/uploads/presign`) with content-type allow-list and per-kind size limits; browser URLs are signed for
  `S3_PUBLIC_ENDPOINT`; without `S3_ENDPOINT`/`S3_ACCESS_KEY` the AWS default credential chain (IRSA) is used.

## Database migrations — expand / contract (backward compatible)

API and worker pods roll gradually, so old and new code run against the same schema at the same time. Every migration
**must be backward compatible with the previously deployed release**:

1. **Expand**: add nullable columns / new tables / new indexes (`CREATE INDEX CONCURRENTLY` in a separate migration for big tables). Never rename or drop in the same release.
2. Deploy code that writes both old and new shapes, backfill in batches (worker job or one-off script).
3. Deploy code that only reads the new shape.
4. **Contract**: drop old columns/tables in a later release.

Migrations run as a separate job (`npx prisma migrate deploy`, via `DIRECT_URL`, bypassing PgBouncer) before the rollout.

**Raw SQL note**: `0001_init` hand-edits the Prisma-generated SQL to make `Product.searchVector` a `GENERATED ALWAYS … STORED`
tsvector (plus an `IMMUTABLE` helper `olivia_immutable_array_to_string`). Prisma cannot model generated columns, so
`prisma migrate dev` will propose `ALTER TABLE "Product" ALTER COLUMN "searchVector" DROP DEFAULT;` — **delete that statement**
from any newly generated migration (use `prisma migrate dev --create-only`, edit, then apply).

## Docker

```bash
docker build -f apps/api/Dockerfile -t olivia-api .   # context = repo root
docker run --rm -p 4000:4000 --env-file apps/api/.env olivia-api                     # API
docker run --rm --env-file apps/api/.env olivia-api node dist/worker.js             # worker
docker run --rm --env-file apps/api/.env olivia-api npx prisma migrate deploy       # migrations
docker run --rm --env-file apps/api/.env olivia-api npm run db:seed                 # idempotent seed
```

Runtime image: `node:22-alpine`, `USER 1000`, tini as PID 1, writes only to `/tmp` (read-only root FS friendly), HEALTHCHECK on `/health/live`.
