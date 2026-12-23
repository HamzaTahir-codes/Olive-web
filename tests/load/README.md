# Olivia Market - k6 load tests

Load, stress, spike and soak tests for the 10,000+ concurrent-user target.
Plain k6 JavaScript, no npm install needed.

| Script | What it does | Default load |
|---|---|---|
| `smoke.js` | Every critical endpoint once per iteration (health, catalog, search, guest cart, login). Runs after every deploy in CD. | 2 VUs, 30s |
| `browse.js` | Realistic shopper: home -> category listing -> search (typeahead + results) -> product detail + reviews -> add to cart as a guest (`x-cart-session`) | ramp to 200 VUs, hold 10m |
| `checkout.js` | Login -> clear cart -> add 1-3 items -> `POST /checkout/quote` -> `POST /checkout` -> `POST /checkout/mock-confirm/:id` -> order detail | ramp to 50 VUs, hold 10m |
| `stress.js` | Ramps to **10,000 VUs** (95% browse, 5% checkout), holds, ramps down. Aborts early if the error rate goes over 1%. | 10,000 VUs |
| `spike.js` | 100 -> 5,000 VUs in 30s (flash sale), hold, drop, recovery window | 5,000 VUs peak |
| `soak.js` | 1,500 VUs for 2h (memory leaks, pool exhaustion) | 1,500 VUs, 2h |

Shared code is in `lib/`: `config.js` (env, SLOs, seeded accounts), `http.js` (headers, URL-grouping tags, think time), `catalog.js`, `auth.js` and `flows.js` (the user journeys).

## SLO thresholds

Applied to `browse`, `checkout`, `stress` and `soak`. A run that breaks a threshold exits non-zero.

- `http_req_duration`: p95 < 500 ms, p99 < 1500 ms
- `http_req_failed`: < 1%
- `checks`: > 99%

Some write endpoints have their own looser per-endpoint thresholds (for example `POST /checkout` p95 < 1.5s). Spike tests allow up to 2% errors and p95 < 1.5s while the surge is under way.

Requests are tagged with a `name` such as `GET /products/:slug`, so metrics stay grouped per endpoint and don't split into one series per URL.

## Running

Install k6 (https://grafana.com/docs/k6/latest/set-up/install-k6/), then:

```bash
# Local docker compose stack (NGINX on :80)
k6 run tests/load/smoke.js

# Against staging
k6 run -e BASE_URL=https://staging.olivia.example tests/load/browse.js
k6 run -e BASE_URL=https://staging.olivia.example -e VUS=100 -e HOLD=15m tests/load/checkout.js

# API only, straight at the API container (skips web pages)
k6 run -e BASE_URL=http://localhost:4000 -e SMOKE_WEB=false tests/load/smoke.js
k6 run -e BASE_URL=http://localhost:4000 -e WEB_PAGES=false tests/load/browse.js

# Results for later analysis
k6 run --summary-export summary.json --out json=metrics.json.gz tests/load/browse.js
```

From GitHub: **Actions -> Load test (k6) -> Run workflow**, then choose the target URL, scenario, `local` or `cloud` mode, and optional peak VUs and duration.

### Environment variables

| Var | Default | Purpose |
|---|---|---|
| `BASE_URL` | `http://localhost` | Public entry point (LB). Web at `/`, API at `/api/v1` |
| `API_URL` | `${BASE_URL}/api/v1` | Override the API base |
| `HEALTH_URL` | `${API_URL}/health` | Health endpoint (the mirror under `/api/v1`, reachable through the LB) |
| `PEAK_VUS` / `VUS` | per script | Peak virtual users |
| `HOLD` / `RAMP` | per script | Steady-state / ramp durations |
| `CHECKOUT_RATIO` | `0.05` | Share of VUs that check out (stress / spike / soak) |
| `THINK_TIME_MULTIPLIER` | `1` | Scale user think time (`0` = hammer mode) |
| `WEB_PAGES` | `true` | Also GET server-rendered pages (home, category, search, product) |
| `WEB_CATEGORY_PATH`, `WEB_SEARCH_PATH`, `WEB_PRODUCT_PATH` | `/categories/{slug}`, `/search?q={q}`, `/products/{slug}` | Web route templates |
| `SMOKE_READ_ONLY` | `false` | Skip cart writes and login (used for the production smoke test) |
| `SMOKE_WEB` | `true` | Include web pages in the smoke test |
| `CHECKOUT_USER_MODE` | `auto` | `auto`: VU 1 uses `customer@olivia.test` and the other VUs each register their own user once. `seeded`: every VU uses the seeded customer (only safe with 1 VU). `register`: every VU registers its own user. |
| `CUSTOMER_EMAIL` / `CUSTOMER_PASSWORD` | seeded customer | Override the seeded account |
| `LOADTEST_EMAIL_DOMAIN` / `LOADTEST_PASSWORD` | `loadtest.olivia.test` / `LoadTest123!` | Credentials for users registered per VU |
| `INSTANCE_COUNT` | `1` | Divides the VUs when you run N k6 instances by hand |
| `K6_CLOUD_PROJECT_ID`, `K6_CLOUD_ZONE` | - | Grafana Cloud k6 settings |

## Running 10,000 VUs

One k6 process can't produce 10k realistic VUs. Each VU in these scripts uses roughly 1-3 MB of memory and holds several connections, so one large machine (16 vCPU / 32 GB) peaks somewhere around 3-6k VUs. You have three options:

1. **Grafana Cloud k6 (simplest).** This is `mode: cloud` in the workflow, which needs `K6_CLOUD_TOKEN` and `K6_CLOUD_PROJECT_ID`:
   ```bash
   k6 cloud login --token $K6_CLOUD_TOKEN
   K6_CLOUD_PROJECT_ID=123456 k6 cloud run -e BASE_URL=https://staging.olivia.example tests/load/stress.js
   ```
   Load zones are set with `K6_CLOUD_ZONE` (see `cloudOptions()` in `lib/config.js`). Pick zones close to the AWS region of the deployment.
2. **k6 Operator on Kubernetes (distributed, self-hosted).** Install [k6-operator](https://github.com/grafana/k6-operator), put the scripts in a ConfigMap, and create a `TestRun` with `parallelism: 4`. The operator splits VUs across runner pods using execution segments, so the scripts need no changes. Run the generators in a **different** cluster or node group from the system under test.
3. **Several k6 machines by hand.** Run N instances with execution segments:
   ```bash
   # machine 1 of 4
   k6 run --execution-segment "0:1/4"   --execution-segment-sequence "0,1/4,2/4,3/4,1" -e BASE_URL=... tests/load/stress.js
   # machine 2 of 4
   k6 run --execution-segment "1/4:2/4" --execution-segment-sequence "0,1/4,2/4,3/4,1" -e BASE_URL=... tests/load/stress.js
   ```
   Or, more crudely, set `INSTANCE_COUNT=4` on each machine. Then merge the results, for example with `--out experimental-prometheus-rw` into a shared Prometheus/Grafana. Each instance evaluates thresholds only for its own slice.

Tune each load-generator host before the run:

```bash
ulimit -n 250000
sudo sysctl -w net.ipv4.ip_local_port_range="1024 65535" net.ipv4.tcp_tw_reuse=1
```

## Test data and environment prerequisites

- The database must be seeded (`npm run db:seed -w @olivia/api`, see `docs/API_CONTRACT.md`).
- **Stock depletion.** Checkout runs decrement stock. An out-of-stock response (`409`) is counted in the `out_of_stock` metric and is *not* treated as a failure. Re-seed or top up stock between long runs.
- **Rate limiting.** The API rate-limits through Redis. In load-test environments, either raise the limits or allowlist the load-generator IPs. Otherwise 10k VUs coming from a handful of IPs will get `429` responses.
- **Users.** `checkout.js`, `stress.js`, `spike.js` and `soak.js` register one user per VU, as `k6.<runId>.vu<N>@loadtest.olivia.test`. Clean them up periodically in non-production environments.
- **Payments.** Checkout runs need Stripe **mock mode** (`STRIPE_SECRET_KEY` unset) so that `mock-confirm` works. If Stripe test keys are set, orders are created but stay `PENDING_PAYMENT`.
- **Never run `checkout`, `stress`, `spike` or `soak` against production.** The workflow refuses to target `vars.PRODUCTION_BASE_URL` unless `allow_production` is ticked.

## Custom metrics

| Metric | Type | Meaning |
|---|---|---|
| `cart_adds` | counter | Successful add-to-cart calls |
| `orders_created` | counter | Orders created by `POST /checkout` |
| `out_of_stock` | counter | `409` responses on cart or checkout |
| `checkout_success` | rate | Checkout journeys that finished end to end |
| `checkout_duration` | trend | Wall time of the whole checkout journey, including think time |
