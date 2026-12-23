# Olivia Market — Capacity Plan (10,000 concurrent users)

Target: **10,000+ concurrent users with no perceived lag** — API p95 < 300 ms
(alert at 500 ms), SSR page TTFB p95 < 800 ms, error rate < 0.5 %.

## 1. Load model

| Assumption | Value | Notes |
|---|---|---|
| Concurrent users (sustained) | 10,000 | design peak 2x = 20,000 for flash sales |
| Think time between navigations | ~12 s | typical e-commerce browsing |
| Page views / s | 10,000 / 12 ≈ **830 pv/s** | |
| HTML (SSR/ISR) requests per page view | 1 | client-side navigations hit the API only |
| API calls per page view | ~3 | catalog, cart, suggest; many are cacheable |
| Static / image requests per page view | 20–40 | **served by CDN / nginx cache, not Node** |
| **API RPS** | ~2,500 sustained, **5,000 peak** | |
| **Web (Next) RPS** | ~830 sustained, **1,700 peak** | |
| Checkout share | ~1–2 % of API traffic | uncached, DB-write path |

## 2. Caching layers (what keeps Node and Postgres cool)

1. **CDN (CloudFront)** — product images from S3 (OAC) and, recommended, Next's
   `/_next/static` via `assetPrefix` → removes ~90 % of bytes and ~85 % of requests.
2. **Edge microcache (nginx, 5 s)** — anonymous `GET /api/v1/{products,categories,vendors}`;
   `proxy_cache_lock` collapses a thundering herd into **one** upstream call per key per 5 s.
   (In production the ALB has no microcache; Redis + CloudFront carry this.)
3. **Next ISR** — product/category pages regenerated in the background; most HTML is cache hits.
4. **Redis cache-aside (API)** — catalog/listing/product TTL 60–300 s, invalidated on writes.
   Expected hit ratio ≥ 90 % for catalog reads.
5. **Read replica** — remaining catalog/search reads go to `DATABASE_READ_URL`.

Result: of ~5,000 peak API RPS, < 500 RPS should reach PostgreSQL.

## 3. Application tier sizing

Per-pod throughput assumptions (to be confirmed by load tests, section 7):

| Workload | Pod size (request / limit) | Throughput at 65 % CPU | Peak pods | HPA range |
|---|---|---|---|---|
| api | 0.5 / 1.5 vCPU, 512 Mi / 1 Gi | ~300 RPS mixed (≥1,000 RPS cache hits) | 5,000 / 300 ≈ **17** | **3 → 30** |
| web | 0.5 / 1.5 vCPU, 512 Mi / 1 Gi | ~150 RPS mixed SSR/ISR | 1,700 / 150 ≈ **12** | **3 → 20** |
| worker | 0.25 / 1 vCPU, 384 Mi / 1 Gi | queue-bound | 2–4 | **2 → 10** (KEDA on queue depth recommended) |

HPA: CPU 65 % + memory 75 %; scale-up +100 % or +4 pods per 15 s, scale-down
max 20 %/min after a 5 min window. A pinned-at-max HPA alerts (`HpaAtMaxReplicas`).

**Nodes** (`app` group, c7i.2xlarge = 8 vCPU / 16 GiB): peak requests ≈
17×0.5 + 12×0.5 + 4×0.25 ≈ 15.5 vCPU → 3 nodes at peak with headroom; floor 3
(one per AZ), ceiling 20. Cluster-autoscaler adds a node in ~60–90 s
(Karpenter ~40 s) — the HPA min replicas + `maxSurge` buffer covers that gap.

## 4. Database connection math

**Rule:** every Prisma client opens up to `connection_limit` connections **per pod**.

### Local (docker compose, PgBouncer transaction mode)
| Client | Pods × limit | Client conns |
|---|---|---|
| api | 3 × 10 | 30 |
| worker | 2 × 5 | 10 |
| **total client conns** | | **40** (PgBouncer `max_client_conn` 2,000) |

PgBouncer → Postgres: `default_pool_size` 40, `max_db_connections` 150 < `max_connections` 200.
Scaling `api` to 10 replicas = 100 client conns, still multiplexed onto ≤ 40 server conns.

### Production (RDS Proxy → RDS PostgreSQL 16, db.r7g.xlarge, 32 GiB)
| Path | Max pods × limit | Max client conns |
|---|---|---|
| api → RDS Proxy (writer, `DATABASE_URL`) | 30 × 10 | 300 |
| worker → RDS Proxy | 10 × 10 | 100 |
| api → read replica (`DATABASE_READ_URL`) | 30 × 10 | 300 |
| migrations (`DIRECT_URL`) | 1 | 1 |

- RDS `max_connections` default for 32 GiB ≈ **3,400**; the proxy may use 90 % of it.
  At worst 400 writer clients — 12 % of capacity, so even total pinning fits.
- Actual concurrency is far smaller: 500 DB-bound RPS × ~5 ms ≈ **3 busy connections**
  on average; pools exist for bursts and slow queries.
- **Prisma + RDS Proxy pinning:** named prepared statements pin sessions. We connect with
  `pgbouncer=true` to avoid them and alarm on `DatabaseConnectionsCurrentlySessionPinned`.
  If pinning remains high, deploy PgBouncer (transaction mode, 2 replicas) in-cluster and
  point `DATABASE_URL` at it; the math above is unchanged.
- Alarm thresholds: CloudWatch `DatabaseConnections` > 2,700 (80 %); Prometheus
  `PostgresConnectionsHigh` > 80 %.

## 5. Redis sizing (ElastiCache, cluster mode, 2 shards × (1 primary + 1 replica), cache.r7g.large)

| Use | Estimate |
|---|---|
| Catalog / listing / product cache | 10k products × ~4 KB + listing pages ≈ **100–200 MB** |
| Rate-limit counters | 20k IPs × ~200 B ≈ 4 MB |
| BullMQ (emails, fan-out, payouts, images) | completed jobs trimmed (`removeOnComplete`) ≈ < 200 MB |
| Ops/s | ~5,000 RPS × 2–3 ops ≈ **15k ops/s** (one shard handles >100k) |

cache.r7g.large = 13 GiB per node → < 5 % used; sized for **availability** (Multi-AZ
failover) not capacity. `maxmemory-policy noeviction` (BullMQ requirement) ⇒ every cache key
MUST have a TTL; alert at 80 % memory. Split cache vs queue clusters if cache grows > 4 GB.

## 6. Edge

- ALB: no pre-warming needed at this scale (~7k RPS peak incl. web); `least_outstanding_requests`.
- WAF: global rate rule 3,000 req / 5 min / IP (≈10 RPS sustained per IP — corporate NATs
  fit); auth 100 req / 5 min / IP.
- nginx (local / single host): `worker_connections 4096` × `worker_processes auto` and
  `worker_rlimit_nofile 65535`; upstream keepalive (128 api / 64 web) avoids TCP churn.

## 7. Load-test targets (k6, `tests/load/` — owned by CI/CD)

| Test | Profile | Pass criteria |
|---|---|---|
| Smoke | 50 VUs, 2 min | 0 errors |
| Load | ramp 0 → 10,000 VUs over 10 min, hold 30 min | API p95 < 300 ms, p99 < 800 ms; SSR p95 < 800 ms; errors < 0.5 %; ≥ 2,500 API RPS |
| Stress | ramp to 20,000 VUs | graceful degradation (429/503, no 5xx storms); HPA reaches ≤ max |
| Spike | 1,000 → 10,000 VUs in 60 s | p95 < 1 s within 3 min (HPA + CA catch up) |
| Soak | 5,000 VUs, 2 h | no memory growth (heap flat), no connection leaks |

Mix: 60 % browse (home/category/product), 20 % search/suggest, 12 % cart, 5 % auth,
3 % checkout (Stripe mock mode). Before load testing through nginx/WAF, exempt the load
generator IPs from rate limits (nginx `geo $rl_exempt`, WAF IP set) or results measure
the limiter, not the system.

Watch during tests: Grafana "Olivia Market - Service Overview" (RPS, p95, 5xx, CPU vs request,
HPA replicas, event-loop lag, PG connections, Redis memory, BullMQ backlog).

## Local load-test results (2026-12-23, single 8-CPU / 8 GB laptop)

Stack: NGINX → 3× api, 2× web, 2× worker, PgBouncer → Postgres 16, Redis 7 (docker compose).
k6 ran inside the NGINX network namespace (127.0.0.1 is rate-limit exempt) with API limits raised.

| Scenario | Result |
|---|---|
| `smoke.js` | 638/638 checks, p95 57 ms, 0% errors |
| `browse.js` 500 VUs, before HTML microcache | **failed**: 11.8% errors, p95 10.7 s (web tier CPU-saturated → NGINX marked both web replicas down → 502 "no live upstreams") |
| `browse.js` 500 VUs, after HTML microcache | 46,600 requests, **0% errors, p95 18 ms, p99 68 ms**, 283 req/s |
| `checkout.js` 150 VUs, after deadlock fix | 602 orders, 0 × 5xx, `POST /checkout` p95 414 ms; only 409 OUT_OF_STOCK once seeded stock ran out (no overselling) |

Fixes that came out of it:
1. **Storefront HTML microcache in NGINX** (10 s, anonymous document loads only, cache lock + serve-stale).
   Catalog pages are identical for all anonymous visitors, so this collapses thousands of renders into ~1 per page per 10 s.
2. **Separate rate-limit buckets** for full page loads, Next.js RSC prefetch/navigation (`RSC: 1` header) and `/_next/image`.
   A single listing page prefetches 30–60 links; sharing one bucket produced 429s for ordinary shoppers.
3. **Checkout deadlock (Postgres 40P01)**: stock rows are now locked in variant-id order and the transaction is retried on
   deadlock/serialization errors (`apps/api/src/lib/tx-retry.ts`).
4. **Web warm-up on boot** (`apps/web/start.cjs`): ISR pages prerendered at image build time (no API reachable) are revalidated
   on start, so new replicas never serve an empty catalogue after a deploy.

**Production follow-up:** in EKS the ALB routes straight to web pods, so the NGINX HTML microcache above does not exist there.
Put CloudFront in front of the ALB with a short TTL (5–10 s) cache policy for anonymous storefront paths
(`/`, `/shop`, `/search`, `/growers`, `/categories/*`, `/products/*`, `/store/*`), no cookies/Authorization in the cache key,
and bypass when the `RSC` header is present — or keep web HPA sized for full render load.
