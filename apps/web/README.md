# @olivia/web — Olivia Market web app

Next.js 15 (App Router) · React 19 · TypeScript strict · Tailwind CSS v3 + `@olivia/design-tokens` preset · TanStack Query · Zustand · react-hook-form + zod · Radix primitives · Stripe Elements.

One app serves the **storefront**, **account area**, **seller onboarding**, **vendor portal** (`/vendor/*`) and **admin** (`/admin/*`).

## Quick start

```bash
# from the repo root
npm install
cp apps/web/.env.example apps/web/.env.local   # adjust API_INTERNAL_URL if the API isn't on :4000
npm run dev -w @olivia/web                       # http://localhost:3000
```

In `next dev` (or with `API_PROXY=1`) the app rewrites `/api/v1/*` → `API_INTERNAL_URL`, so the browser talks to a
same-origin API (no CORS; the `refresh_token` cookie on path `/api/v1/auth` just works). Behind NGINX/ALB, `/api/` is routed
to the API directly.

| Script | What it does |
|---|---|
| `npm run dev -w @olivia/web` | Dev server on :3000 |
| `npm run build -w @olivia/web` | Production build (`output: 'standalone'`). Works with the API **down** — see below |
| `npm run start -w @olivia/web` | `next start -p 3000` |
| `npm run lint -w @olivia/web` | ESLint (flat config, `next/core-web-vitals` + `next/typescript`) |
| `npm run typecheck -w @olivia/web` | `tsc --noEmit` |
| `npm test -w @olivia/web` | Vitest + Testing Library (jsdom) |

Set `NEXT_DIST_DIR=.next-build` to build into a separate folder while a dev server owns `.next`.

## Environment

See [`.env.example`](./.env.example). `NEXT_PUBLIC_*` are inlined at **build** time (Docker build args);
`API_INTERNAL_URL` is read by the Node server at **runtime**.

| Var | Default | Used by |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `/api/v1` | browser API client |
| `API_INTERNAL_URL` | `http://localhost:4000/api/v1` | RSC/ISR fetches, dev rewrite |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | canonical URLs, sitemap, OG |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | — | Stripe Payment Element; unset ⇒ mock payment flow |
| `NEXT_PUBLIC_S3_PUBLIC_URL`, `NEXT_PUBLIC_CDN_URL`, `IMAGE_HOSTS` | — | extra `next/image` remote patterns |

## Routes

| Area | Routes |
|---|---|
| Storefront (ISR/SSR) | `/` (ISR 60s) · `/shop` · `/categories/[slug]` (alias `/c/[...slug]`) · `/search?q=` · `/products/[slug]` (ISR 300s, alias `/p/[slug]`) · `/growers` · `/store/[slug]` (ISR 300s) · `/cart` · `/sell` |
| Checkout | `/checkout` (single page: Address → Shipping & review → Payment; `/checkout/address|review|payment` redirect to it) · `/checkout/confirmation/[orderId]` |
| Auth | `/login` · `/register` · `/forgot-password` · `/reset-password?token=` · `/verify-email?token=` |
| Account | `/account/orders`, `/account/orders/[id]`, `/account/addresses`, `/account/wishlist`, `/account/profile`, `/account/notifications` |
| Seller onboarding | `/sell/apply` → `/sell/profile` → `/sell/payouts` → `/sell/status` |
| Vendor (role VENDOR) | `/vendor`, `/vendor/products`, `/vendor/products/new`, `/vendor/products/[id]`, `/vendor/inventory`, `/vendor/orders`, `/vendor/orders/[id]`, `/vendor/coupons`, `/vendor/payouts`, `/vendor/reviews`, `/vendor/settings` |
| Admin (role ADMIN) | `/admin`, `/admin/vendors`, `/admin/vendors/[id]`, `/admin/products`, `/admin/categories`, `/admin/orders`, `/admin/orders/[id]`, `/admin/users`, `/admin/reviews`, `/admin/coupons`, `/admin/audit-log` |
| Infra | `/api/health` (static 200, no API call) · `/sitemap.xml` · `/robots.txt` |

## Architecture notes

- **Data layer** (`src/lib/api/`): `client.ts` is a framework-free fetch wrapper (`createApiClient`) — bearer token from the
  in-memory Zustand auth store, `x-cart-session` header for guests, and **single-flight** `POST /auth/refresh` on 401 with
  one retry. `server.ts` holds cacheable RSC fetchers (`next: { revalidate, tags }`) that degrade to empty data/`null`
  when the API is unreachable. `endpoints.ts` is the typed surface; it normalises `T[]` vs `{ data: T[] }`.
- **Auth**: access token lives only in memory; a non-sensitive `olivia-has-session` flag decides whether to attempt a
  silent refresh on page load. Protected areas use client guards (`RequireAuth`) in their layouts that refresh first,
  then redirect to `/login?next=…` (middleware can't see the in-memory token).
- **Cart**: TanStack Query `['cart']` with optimistic add / quantity (debounced 400 ms) / remove + Undo; rollback on
  error. Guest session uuid in `localStorage['olivia-cart-session']`, merged via `POST /cart/merge` after sign-in.
- **Rendering for scale**: catalog HTML never contains per-user data (wishlist hearts, cart count, user menu are client
  islands). PDP refreshes price/stock client-side after hydration (staleTime 30 s). `generateStaticParams` returns `[]`
  when the API is down, so pages render on demand instead of failing the build.
- **Performance**: `next/image` everywhere with token `sizes`, priority on LCP images, 4:5 aspect boxes (no CLS),
  Recharts and Stripe loaded via `next/dynamic`, hover/focus prefetch on product cards and dashboard nav.

## Docker

Build context is the **repo root**:

```bash
docker build -f apps/web/Dockerfile -t olivia-web \
  --build-arg NEXT_PUBLIC_API_URL=/api/v1 \
  --build-arg NEXT_PUBLIC_SITE_URL=https://olivia.market .
docker run -p 3000:3000 -e API_INTERNAL_URL=http://api:4000/api/v1 olivia-web
```

Multi-stage `node:22-alpine`, runs `node apps/web/server.js` as UID 1001 on `0.0.0.0:3000`, honours
`KEEP_ALIVE_TIMEOUT`, `HEALTHCHECK` hits `/api/health`.

## Tests

`src/**/*.test.ts(x)`: price/date formatting, listing URL ↔ API param mapping (dollars → cents), cart optimistic
reducers + UI store, API client (headers, refresh retry, single-flight, failure → sign-out, error mapping), and UI
primitives (Button, PriceTag, RatingStars, Pagination, Input, QuantityStepper, Breadcrumbs, Stepper, EmptyState).
