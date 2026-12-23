# Olivia Market: a multi-vendor marketplace for olives

Olivia Market is an online marketplace for olives, olive oil and related products, such as tapenades, olive-wood ware, olive-oil soap and gift sets. Independent **vendors** sign up, set up their own stores and sell. **Customers** browse, buy, track orders and leave reviews. **Admins** approve vendors, moderate the catalog and run the platform.

It is built to handle **10,000+ concurrent users**. The app tier keeps no state, so you can run as many copies as you need behind a load balancer. It also uses caching at several layers and a database setup tuned for high concurrency.

---

## Contents
1. [Features](#features)
2. [Architecture](#architecture)
3. [How it works](#how-it-works)
4. [Repository layout](#repository-layout)
5. [Quick start (Docker)](#quick-start-docker)
6. [Local development without Docker](#local-development-without-docker)
7. [Configuration](#configuration)
8. [Testing](#testing)
9. [Scalability & performance](#scalability--performance)
10. [CI/CD](#cicd)
11. [Deploying to AWS](#deploying-to-aws)
12. [Security](#security)
13. [Branches](#branches)
14. [Roadmap / known gaps](#roadmap--known-gaps)

---

## Features

### Customers
- Browse by category, view individual store pages, and use typo-tolerant full-text search with instant suggestions.
- Filter by price, origin and rating, and sort by relevance, price, newest or rating.
- Product pages have an image gallery, a variant picker (for example 250 ml, 500 ml or 1 L), the vendor's details and reviews.
- Guests have a cart that is **merged into their account when they log in**. Cart updates show on screen immediately, before the server confirms them.
- Checkout has three steps: address, then shipping and review (including coupons), then payment. Payment uses Stripe Elements, or a test mode when no Stripe key is set.
- An order containing items from several vendors is **split per vendor**, and each vendor ships and tracks its own part.
- The account area has order history and detail (with cancel before shipping), saved addresses, a wishlist, profile and password settings, and notifications.
- Customers who bought a product can review it.
- Email verification and password reset.

### Vendors
- A "Sell with us" sign-up flow: **apply, then set up the store profile (logo and banner), then connect Stripe payouts, then wait for admin approval**.
- A dashboard with revenue, order and average-order-value charts and top products.
- Product management: multiple variants, multiple images uploaded straight to S3, statuses (draft, active, archived), and bulk inventory editing.
- Order handling: vendors see **only their own items**, update status and add a tracking number and carrier.
- Store-specific coupons, payout history, reviews and store settings.

### Admins
- A dashboard with platform-wide figures.
- Approve, reject or suspend vendors, and set commission per vendor.
- Moderate products and reviews, and manage the category tree.
- View all orders and issue refunds, manage users (change role, disable account), create platform-wide coupons, and read the **audit log** of all admin actions.

### Platform
- Stripe Connect Express onboarding and weekly vendor payouts, minus the platform commission.
- Transactional emails are sent by a background worker: welcome, verify email, password reset, order confirmation, new order for a vendor, vendor approved, order shipped.
- SEO: server-rendered pages, OpenGraph tags, JSON-LD structured data (product, rating, breadcrumbs), `sitemap.xml` and `robots.txt`.
- Accessibility: built to WCAG 2.1 AA, with a contrast-checked design system, keyboard navigation, 44 px touch targets and reduced-motion support. Light and dark themes.

---

## Architecture

```
                        ┌───────────────────────── Production (AWS) ─────────────────────────┐
 Browser ──► CloudFront ─► WAF ─► ALB ─┬─► web pods  (Next.js, HPA 3→20) ──┐                 │
 (images: S3 + CloudFront CDN)         └─► api pods  (Fastify, HPA 3→30) ──┼─► RDS Proxy ─► RDS Postgres (Multi-AZ + read replica)
                                                         worker pods (BullMQ, HPA 2→10) ──┴─► ElastiCache Redis (cluster, TLS)
                        └────────────────────────────────────────────────────────────────────┘

                        ┌──────────────────────── Local (docker compose) ────────────────────┐
 Browser ──► NGINX :80 ─┬─► web ×2 (least_conn, page microcache)                            │
                        └─► api ×3 (least_conn, API microcache) ─► PgBouncer ─► Postgres 16   │
                              worker ×2 ───────────────────────────────────────► Redis 7     │
                              RustFS (S3-compatible) · MailHog (SMTP sink)                   │
                        └────────────────────────────────────────────────────────────────────┘
```

| Layer | Technology |
|---|---|
| Web app | **Next.js 15** (App Router), React 19, TypeScript, Tailwind CSS with a custom design-token preset, TanStack Query, Zustand, react-hook-form + zod, Recharts |
| API | **Fastify 5**, TypeScript, **Prisma** (database access), zod validation, pino logs, OpenAPI docs at `/api/docs`, Prometheus metrics at `/metrics` |
| Data | **PostgreSQL 16** (full-text search + `pg_trgm` for typo tolerance), **Redis 7** (cache, shared rate limits, job queues) |
| Background jobs | **BullMQ** worker: emails, weekly payouts, expiring unpaid orders, rating recalculation |
| Payments | **Stripe** payments + **Stripe Connect Express** for vendor payouts. Mock mode when no key is set |
| Storage | S3: RustFS locally, Amazon S3 + CloudFront in production. Uploads go straight from the browser using presigned URLs |
| Load balancing | **NGINX** locally; **AWS ALB** with the Load Balancer Controller in production |
| Orchestration | Docker Compose locally, **Kubernetes (EKS)** with kustomize in production |
| Infrastructure | **Terraform**: VPC, EKS, RDS (Multi-AZ + read replica + RDS Proxy), ElastiCache, S3 + CloudFront, ECR, WAF, Route 53 + ACM, Secrets Manager, CloudWatch alarms |
| Observability | Prometheus alert rules + Grafana dashboard, structured JSON logs, request IDs passed between services |
| CI/CD | GitHub Actions: lint, typecheck, unit, integration and browser tests, image builds, Trivy and CodeQL scans, staging then production deploys with approval and automatic rollback |

---

## How it works

### Request flow
1. The **load balancer** (NGINX or ALB) receives every request. `/api/*` goes to the API copies and everything else goes to the web copies. Each request goes to the copy with the fewest open connections.
2. **Web (Next.js)** renders pages on the server. Catalog pages such as home, categories, products and stores are pre-rendered and refreshed every 60–300 seconds. Search and filtered listings are rendered on each request from the URL, with loading placeholders shown while data streams in. Account, vendor and admin areas run in the browser and call the API directly.
3. **API (Fastify)** checks every request against a schema and verifies the user's login token and role. It reads catalog data **from Redis first**, and only goes to Postgres (preferring the read replica) on a cache miss. Writes go to the primary database and clear the related cache entries.
4. Slow work such as emails, payouts and order expiry goes onto a **BullMQ queue** in Redis and is handled by separate **worker** processes, so API responses stay fast.

### Authentication
- After login, the browser gets an **access token** valid for 15 minutes, which it keeps only in memory. It also gets a **refresh token** valid for 30 days, stored in an httpOnly, SameSite cookie that is only sent to `/api/v1/auth`.
- Refresh tokens are **replaced on every use** and stored hashed in the database. If an old one is reused, every session in that chain is revoked, which stops a stolen token from working.
- When the browser gets a 401, it refreshes the token once (even if several requests failed at the same time) and retries.
- Passwords are hashed with **scrypt**. Login and auth endpoints have stricter rate limits, shared across all API copies through Redis.

### Cart and checkout
- Guests get a random cart ID stored in localStorage and sent as the `x-cart-session` header. When they log in, that cart is merged into their account's cart.
- The checkout quote **recalculates every price on the server**, then applies coupons, shipping (per vendor, free above a threshold) and tax.
- Placing an order runs as **one database transaction**:
  - **Stock is reduced with a conditional update** (`stock >= quantity`), so an item can never be oversold however many people buy at once. In testing, 8 buyers competed for 3 units: exactly 3 succeeded and 5 got `409 OUT_OF_STOCK`.
  - Stock rows are always locked in the same order (by variant ID), and the transaction is retried if Postgres reports a deadlock or serialization conflict.
  - Coupon usage is reserved in the same transaction.
  - The order is split into one `VendorOrder` per vendor, each with commission and vendor payout worked out.
- Payment: the API creates a Stripe **PaymentIntent** (with an idempotency key so it can't be charged twice). The **Stripe webhook**, which has its signature verified, marks the order paid. Unpaid orders expire and their stock is returned.

### Vendor lifecycle
`apply (PENDING)` → store profile → Stripe Connect onboarding → **admin approves** (`APPROVED`) → products can go live → orders arrive in the vendor's dashboard → the vendor ships and adds tracking → weekly payouts are sent as Stripe transfers, minus commission (`vendor.commissionPct`, or the platform default `PLATFORM_COMMISSION_PCT`).

### Caching layers (fastest first)
| Layer | What | Lifetime |
|---|---|---|
| CDN / browser | `/_next/static` files with hashed names, product images | 1 year (never change) |
| NGINX page cache | Full page loads of storefront pages for **visitors who aren't logged in** | 10 s, only one request per page reaches the web servers at a time, keeps serving the last copy if the web tier fails |
| NGINX API cache | Public `GET /api/v1/products|categories|vendors` | 5 s |
| Next.js pre-rendered pages | Home, product, category and store pages | refreshed every 60–300 s, and refreshed again whenever a web copy starts |
| Redis | Catalog lists, product detail, categories, vendors | 60–300 s, cleared when the data changes |
| HTTP | `ETag` / `304 Not Modified` on public GETs | — |

---

## Repository layout

```
.
├── apps/
│   ├── api/                 Fastify API + BullMQ worker (Prisma schema, migrations, seed, tests, Dockerfile)
│   └── web/                 Next.js storefront, vendor portal and admin (components, tests, Dockerfile)
├── packages/
│   └── design-tokens/       Colors, type and spacing tokens, CSS variables and Tailwind preset (@olivia/design-tokens)
├── infra/
│   ├── nginx/               Load-balancer config (upstreams, caches, rate limits, security headers)
│   ├── docker/              Postgres init SQL (extensions)
│   ├── k8s/                 Kustomize base + staging/production overlays (HPA, PDB, NetworkPolicy, Ingress)
│   ├── terraform/           AWS modules + environments/{staging,production}
│   └── monitoring/          Prometheus config and alerts, Grafana dashboard
├── tests/
│   ├── e2e/                 Playwright browser tests (separate package)
│   └── load/                k6 scripts: smoke, browse, checkout, stress (10k users), spike, soak
├── .github/                 CI, CD, Terraform, CodeQL and load-test workflows, Dependabot, templates
├── docs/
│   ├── ARCHITECTURE.md      System design and which team owns what
│   ├── API_CONTRACT.md      Endpoints, data model, error and pagination formats
│   ├── design/              Design system, page wireframes, user flows, performance and UX guidance
│   └── ops/                 RUNBOOK, SCALING (with load-test results), SECURITY
├── docker-compose.yml       Full local stack
└── docker-compose.prod.yml  Production-style resource settings (needs a 16 GB+ host)
```

---

## Quick start (Docker)

**Requirements:** Docker Desktop (Compose v2) with about 6 GB of RAM available.

```bash
cp .env.example .env
docker compose up -d --build
```

The first build takes a few minutes. Once all containers report healthy:

| URL | What |
|---|---|
| http://localhost | The store (through the NGINX load balancer) |
| http://localhost/api/docs | Interactive API documentation (OpenAPI) |
| http://localhost:8025 | MailHog, which catches every email the app sends |
| http://localhost:9001 | RustFS console for image storage (`olivia` / `olivia-minio-secret`) |

**Demo accounts** (created by the seed step):

| Role | Email | Password |
|---|---|---|
| Admin | `admin@olivia.test` | `Admin123!` |
| Vendor ("Kalamata Groves") | `vendor@olivia.test` | `Vendor123!` |
| Customer | `customer@olivia.test` | `Customer123!` |

The seed creates 8 categories, 6 vendors and 48 products with variants. Running it again does not create duplicates.

Without `STRIPE_SECRET_KEY`, checkout runs in **mock payment mode**: a "Confirm test payment" step marks the order paid without charging anything.

Common commands:

```bash
docker compose ps                         # health of every service
docker compose logs -f api                # follow API logs
docker compose up -d --scale api=5        # scale the API; NGINX picks up new copies within ~10 s
docker compose run --rm migrate           # re-run migrations and seed
docker compose down                       # stop (add -v to also delete data volumes)
```

> **Windows / Git Bash:** run `export MSYS_NO_PATHCONV=1` first, otherwise values such as `/api/v1` get rewritten into Windows paths.

---

## Local development without Docker

You need **Node 22+**, plus **PostgreSQL 16** and **Redis 7** running. The easiest way is to start only those from Compose: `docker compose up -d postgres redis minio mailhog`.

```bash
npm install                                   # installs all workspaces
cp apps/api/.env.example apps/api/.env        # point DATABASE_URL / DIRECT_URL / REDIS_URL at your services
cp apps/web/.env.example apps/web/.env.local

npm run db:deploy -w @olivia/api              # apply migrations
npm run db:seed   -w @olivia/api              # demo data

npm run dev:api                               # API on http://localhost:4000 (tsx watch)
npm run dev:worker -w @olivia/api             # background worker (emails, payouts, order expiry)
npm run dev:web                               # web on http://localhost:3000 (calls to /api/v1 are proxied to the API)
```

Useful scripts (run per workspace with `-w @olivia/api` or `-w @olivia/web`, or across all from the root):

| Script | What it does |
|---|---|
| `npm run lint` / `typecheck` / `test` | ESLint, `tsc --noEmit`, Vitest |
| `npm run build` | Production build (`dist/` for the API, `.next/` for the web app) |
| `npm run test:integration -w @olivia/api` | Migrates, seeds, then runs tests against a real Postgres and Redis |
| `npm run db:migrate -w @olivia/api` | Create a new migration in development (see the note below) |

> **Migrations:** `Product.searchVector` is a generated Postgres column, which Prisma can't model. When `prisma migrate dev` generates a migration, **delete** any line `ALTER TABLE "Product" ALTER COLUMN "searchVector" DROP DEFAULT;`. Migrations must be **expand, then contract**: add first, remove in a later release. A rollback only reverts code, never the database schema.

---

## Configuration

All settings come from environment variables; see [`.env.example`](.env.example), [`apps/api/.env.example`](apps/api/.env.example) and [`apps/web/.env.example`](apps/web/.env.example). The most important ones:

| Variable | Used by | Purpose |
|---|---|---|
| `DATABASE_URL` | api | Pooled connection (PgBouncer or RDS Proxy, `?pgbouncer=true`) |
| `DIRECT_URL` | api | Direct connection to the primary database, used for migrations |
| `DATABASE_READ_URL` | api | Read replica for catalog reads (falls back to `DATABASE_URL`) |
| `REDIS_URL`, `REDIS_CLUSTER` | api, worker | `redis://` or `rediss://`. Set `REDIS_CLUSTER=true` for ElastiCache in cluster mode |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | api | Secrets used to sign login tokens |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | api | Leave empty for mock payments |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | web | Enables Stripe Elements on the payment step |
| `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, `S3_BUCKET`, `S3_PUBLIC_URL`, `S3_FORCE_PATH_STYLE` | api | Image storage. Leave the endpoint and keys empty on AWS to use the pod's IAM role (IRSA) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | worker | Outgoing email (MailHog locally, Amazon SES in production) |
| `PLATFORM_COMMISSION_PCT` | api | Default platform commission (10) |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW`, `AUTH_RATE_LIMIT_MAX` | api | Rate limits, shared across copies through Redis |
| `TRUST_PROXY` | api | Trust the `X-Forwarded-*` headers set by the load balancer |
| `API_INTERNAL_URL` | web | Address the web server uses to reach the API, e.g. `http://api:4000/api/v1` |
| `NEXT_PUBLIC_API_URL` | web | Address the browser uses for the API (default `/api/v1`) |

---

## Testing

| Suite | Command | Notes |
|---|---|---|
| API unit and route tests | `npm test -w @olivia/api` | 55 tests, **no database needed** (Prisma and Redis are faked). Add `-- --coverage` for a coverage report |
| API integration tests | `npm run test:integration -w @olivia/api` | Need a real Postgres and Redis |
| Web unit and component tests | `npm test -w @olivia/web` | 43 tests: price formatting, cart store, API client token refresh, UI components |
| Browser tests (Playwright) | `cd tests/e2e && npm ci && npx playwright install && E2E_BASE_URL=http://localhost npx playwright test` | Browse and add to cart, guest-to-login checkout, vendor creates a product, admin approves a vendor |
| Load tests (k6) | see [`tests/load/README.md`](tests/load/README.md) | `smoke`, `browse`, `checkout`, `stress` (ramps to 10,000 users), `spike`, `soak` |

Running k6 against the local stack (inside NGINX's network, where rate limits don't apply):

```bash
docker run --rm --network container:olivia-nginx-1 -v "$PWD/tests/load:/scripts:ro" \
  -e BASE_URL=http://127.0.0.1 -e VUS=500 -e RAMP=30s -e HOLD=1m grafana/k6 run /scripts/browse.js
```

---

## Scalability & performance

How the system is built to handle 10,000+ concurrent users:

- **Stateless app servers**: there are no in-memory sessions; authentication is a signed token and every copy shares state through Postgres and Redis, so you can run any number of copies.
- **Load balancing**: `least_conn` routing (ALB in production uses least outstanding requests). Long-lived connections to the app servers are reused. A failing copy is taken out of rotation automatically, and only safe, repeatable requests are retried on another copy.
- **Autoscaling**: Kubernetes HPAs scale the API (3→30), web (3→20) and worker (2→10) copies. The cluster autoscaler or Karpenter adds servers as needed. PodDisruptionBudgets, spreading across availability zones, and rolling updates with no copy taken down early mean deploys don't drop traffic.
- **Database**: PgBouncer or RDS Proxy pools connections. A read replica serves catalog reads. Indexes cover every foreign key and the hot filters (including GIN indexes for full-text and trigram search). Stock updates are race-free.
- **Caching**: the cache layers described [above](#caching-layers-fastest-first), plus a CDN for static files and images.
- **Protection under load**: the API returns 503 instead of falling over when overloaded (`@fastify/under-pressure`). Rate limits are shared across copies, and the WAF applies rate-based rules.
- **Graceful shutdown**: on SIGTERM each copy stops accepting new requests, finishes the ones in progress and shuts down its workers. Readiness checks and a `preStop` delay let the load balancer stop sending traffic first.

**Measured locally** on a single 8-CPU / 8 GB laptop with 3 API and 2 web copies (full write-up in [`docs/ops/SCALING.md`](docs/ops/SCALING.md)):

| Scenario | Result |
|---|---|
| 500 users browsing | 46,600 requests, **0% errors, 95% under 18 ms, 99% under 68 ms** |
| 150 users checking out | 602 orders, 0 server errors, **no overselling**, 95% of orders placed in under 414 ms |

The capacity plan for production (replica counts, connection limits, Redis sizing) is in [`docs/ops/SCALING.md`](docs/ops/SCALING.md).

---

## CI/CD

GitHub Actions workflows live in [`.github/workflows`](.github/workflows):

| Workflow | Trigger | What it does |
|---|---|---|
| `ci.yml` | PRs and pushes to `main` | Runs only for changed areas. Lint, typecheck, unit tests with coverage, build. API integration tests on Postgres and Redis. Playwright browser tests behind NGINX. Docker image builds. Trivy image scan and `npm audit`. A single **`CI OK`** job to use as the required check |
| `codeql.yml` | PRs, pushes, weekly | Code security scanning |
| `cd.yml` | Push to `main`, `v*` tags | Builds and pushes images to ECR (signed in through GitHub's OIDC, no stored keys). Deploys to **staging**: migrations, rolling update, k6 smoke test. Then **production** after approval. **Automatic rollback** on failure |
| `terraform.yml` | PRs and `main` touching `infra/terraform` | Format, validate and plan, with the plan posted on the PR. Applies on `main` after approval |
| `load-test.yml` | Manual | Runs any k6 scenario against a URL you choose |

GitHub setup that's required (secrets, environments, AWS roles) is listed under [Deploying to AWS](#deploying-to-aws).

---

## Deploying to AWS

The full guide is in [`docs/ops/RUNBOOK.md`](docs/ops/RUNBOOK.md). In short:

1. **Create the Terraform state storage** once per account: an S3 bucket and a DynamoDB lock table, using the commands in `infra/terraform/environments/*/backend.tf`. Put your bucket name in both `backend.tf` files.
2. **Apply Terraform** for staging first:
   ```bash
   cd infra/terraform/environments/staging
   cp staging.tfvars.example staging.tfvars      # set the domain, allowed admin CIDRs and alarm emails
   terraform init && terraform apply -var-file=staging.tfvars
   ```
3. **Fill in the secrets** Terraform can't generate, in Secrets Manager under `olivia/<env>/stripe`: the Stripe keys and webhook secret, and the SES SMTP credentials. Point the Stripe webhook at `https://<domain>/api/v1/webhooks/stripe`.
4. **Create the GitHub sign-in to AWS**: an OIDC identity provider for `token.actions.githubusercontent.com`, plus roles for ECR push, deploy and Terraform.
5. **Install the cluster add-ons** with Helm: aws-load-balancer-controller, metrics-server, cluster-autoscaler or Karpenter, external-secrets, external-dns, and kube-prometheus-stack.
6. **Replace the placeholders**: the account ID `123456789012`, the domain `olivia.example.com`, the ACM and WAF ARNs in `infra/k8s/overlays/production/ingress-alb.yaml`, and the IRSA role ARNs.
7. **Configure GitHub**:
   - Repo secrets `AWS_ECR_PUSH_ROLE_ARN` and `AWS_TERRAFORM_ROLE_ARN`.
   - Environments `staging` and `production`, with required reviewers on production. Each needs the secret `AWS_DEPLOY_ROLE_ARN` and the variables `EKS_CLUSTER_NAME` and `BASE_URL`.
   - Repo variable `AWS_REGION`.
8. **Switch the pipelines on** by setting the repository variables `TERRAFORM_ENABLED=true` and `CD_ENABLED=true`. Until then, the CD and Terraform plan/apply jobs are skipped, so `main` stays green before AWS exists.
9. Push to `main`. CD deploys to staging, then to production once approved.

> **Cost note:** the production defaults (Multi-AZ RDS with a replica, a 2-shard Redis cluster, three NAT gateways, compute-optimised servers) are sized for 10k+ users and cost a few thousand USD a month. Start with staging-sized values until traffic grows.
>
> **Recommended before launch:** put **CloudFront in front of the ALB** with a short (5–10 s) cache for anonymous storefront pages. This gives production the same protection the NGINX page cache gives locally. Details are in `docs/ops/SCALING.md`.

---

## Security

- Login tokens: short-lived access tokens kept in memory, plus httpOnly refresh cookies that are replaced on each use, with reuse detection.
- Role-based access on every route; vendors can only reach their own data.
- Every input is validated with zod, and all database access goes through Prisma with parameterised queries.
- Rate limits are applied at NGINX or the WAF and again in the API (shared through Redis). Login endpoints have stricter limits.
- Security headers come from `@fastify/helmet`, Next.js and NGINX: CSP frame-ancestors, nosniff, Referrer-Policy and HSTS in production.
- Stripe webhook signatures are verified, and payments use idempotency keys.
- Containers run as non-root with a read-only root filesystem. Kubernetes uses restricted Pod Security admission and NetworkPolicies.
- Secrets live in AWS Secrets Manager and are loaded through External Secrets; nothing is committed. TLS uses ACM certificates.
- CI runs CodeQL, Trivy, `npm audit` and Dependabot.

See [`docs/ops/SECURITY.md`](docs/ops/SECURITY.md) for details.

---

## Branches

Each area of work lives on its own branch, and each branch builds on the one before it. Merge them in this order:

| # | Branch | Contents |
|---|---|---|
| 1 | `feature/foundation` | Root workspace, lockfile, architecture and API contract docs, README |
| 2 | `feature/design-system` | `packages/design-tokens`, `docs/design` |
| 3 | `feature/backend-api` | `apps/api` |
| 4 | `feature/frontend-web` | `apps/web` |
| 5 | `feature/devops-infra` | Docker Compose, NGINX, Kubernetes, Terraform, monitoring, ops docs |
| 6 | `feature/ci-cd` | GitHub Actions, Playwright browser tests, k6 load tests |

---

## Roadmap / known gaps

- A public index of all stores at `/vendors` (today `/growers` lists them and `/store/[slug]` shows each store).
- Per-vendor shipping settings (shipping is a flat rate per vendor with a free-shipping threshold).
- Storing reasons for rejections, blocks and refunds; partial refunds from the admin UI.
- Public endpoint for a vendor's combined reviews.
- A GitHub sign-in (OIDC) Terraform module, and a cheaper "starter" production profile.
- A distributed k6 run at the full 10,000 users against staging (scripts are ready; see `tests/load/README.md`).
