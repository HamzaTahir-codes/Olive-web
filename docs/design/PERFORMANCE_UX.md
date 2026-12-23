# Olivia Market — Perceived Performance & UX at Scale

> Owner: UI/UX. Audience: frontend engineers (`apps/web`) and DevOps (CDN/caching).
> Context: 10k+ concurrent users, Next.js 15 App Router with ISR, Redis-cached API, CloudFront CDN (`docs/ARCHITECTURE.md`).
> Goal: the site must **feel** instant even when the API is under load — and degrade gracefully when it isn't.

---

## 1. Targets (p75, mobile 4G, mid-tier Android — measured with web-vitals RUM)

| Metric | Storefront (Home, listing, PDP) | Cart/Checkout | Dashboards |
|---|---|---|---|
| LCP | **≤ 2.0s** (hard limit 2.5s) | ≤ 2.5s | ≤ 2.5s |
| INP | ≤ 150ms (limit 200ms) | ≤ 150ms | ≤ 200ms |
| CLS | ≤ 0.05 (limit 0.1) | ≤ 0.05 | ≤ 0.1 |
| TTFB | ≤ 400ms (ISR/CDN hit ≤ 150ms) | ≤ 600ms | ≤ 600ms |
| JS (first load, gzipped) | ≤ 130KB route + shared | ≤ 180KB (Stripe loads lazily on step 3) | ≤ 250KB |
| Add-to-cart feedback | visual response ≤ 100ms (optimistic) | — | — |

LCP element per page: Home → hero image; Listing → first row product image (or H1 if text-heavy); PDP → main gallery image; Store → banner; Confirmation → H1 text.
Budgets enforced in CI via Lighthouse CI (`performance ≥ 90` mobile on Home, a category, a PDP) — CI agent to wire up.

---

## 2. Rendering & caching strategy (UX-facing summary)

| Page | Strategy | Why |
|---|---|---|
| Home, category, PDP, store | ISR (60–300s) + on-demand revalidate on vendor write | CDN-served HTML ⇒ fast TTFB even at 10k users; API not hit per request |
| PDP dynamic bits (stock, price for chosen variant) | Client fetch after hydration via TanStack Query (`staleTime 30s`) | ISR page may be up to 5 min stale; stock must be fresh at add-to-cart |
| Search results | SSR with `Cache-Control: s-maxage=30, stale-while-revalidate=120` keyed on full query | Long tail of queries; Redis behind |
| Cart, checkout, account, dashboards | Client-rendered behind auth, shell is static | Personal data; never cache at CDN |
| Header cart count / user menu | Client island hydrated from TanStack Query | Keeps catalog HTML cacheable (no per-user HTML) |

Rule: **no per-user data in ISR/SSR HTML of catalog pages.** Personalization (wishlist hearts, cart count, "Hi Maria") renders client-side into reserved space (no layout shift).

---

## 3. Skeletons & loading states

1. **First load** of a client-fetched region → skeleton that matches final geometry exactly (same aspect ratios, line heights, card counts). Components in `DESIGN_SYSTEM.md §5.17`.
2. **Refetch / filter change** → keep previous data visible (`placeholderData: keepPreviousData`), dim to `opacity-60`, show 2px top progress bar (`bg-primary`, `z-header`). Never flash back to skeletons.
3. **Delay & min duration**: show skeleton/spinner only if loading > 150ms; once shown, keep ≥ 300ms to avoid flicker.
4. **Route transitions**: every App Router segment has `loading.tsx` with the page skeleton; header/footer/sidebar never unmount (they're in layouts).
5. **Button-level loading** for mutations (spinner in button, width locked) — don't block the page.
6. **Streaming**: PDP streams main product (cached) first; reviews and "You may also like" in `<Suspense>` with skeletons below the fold.
7. **Counts**: grid skeleton count = expected page size up to viewport (base 4, md 6, lg 8, xl 12), not 24.
8. Long operations (> 2s, e.g. image upload, refund, CSV): determinate progress bar or step text ("Uploading 2 of 5…").

---

## 4. Optimistic UI

| Action | Optimistic behavior | Reconciliation |
|---|---|---|
| Add to cart | Increment badge (`animate-bump`), insert/merge line into cached cart, open drawer/toast immediately | `POST /cart/items` → replace cache with server cart. Error → rollback + error toast. Stock clamp → warning toast with real qty |
| Change qty | Update line & subtotal instantly; debounce 400ms; send last value only | Server response replaces line; conflict → revert + inline message |
| Remove line | Collapse line instantly, Undo toast 5s | DELETE sent immediately; Undo re-adds via POST |
| Wishlist toggle | Fill/unfill heart instantly | Revert on error |
| Notification read | Remove unread styling instantly | Silent retry once |
| Vendor inventory edits | Local draft state; batch save | Show per-row error on failure, keep other rows saved |
| Admin approve / hide review | Move row out of the current tab with fade, Undo in toast | Revert row on error |

Implementation: TanStack Query `onMutate` (snapshot + `setQueryData`), `onError` (restore snapshot), `onSettled` (`invalidateQueries(['cart'])`). Cart UI-only state (drawer open, pending lines) in Zustand. **Never** optimistic for: payment, order placement, refunds, role changes, vendor status (these show explicit loading and confirm server success).

---

## 5. Images (next/image)

Source: S3 + CloudFront; configure `images.remotePatterns` for the CDN host and `images.unsplash.com` (seed data). Use Next image optimizer (or CloudFront image handler) with AVIF + WebP (`images.formats: ['image/avif','image/webp']`), `minimumCacheTTL ≥ 31536000` for immutable, hashed upload URLs.

| Usage | Aspect (token) | Rendered size | `sizes` (from `media.sizes`) | Priority / loading | Upload min |
|---|---|---|---|---|---|
| ProductCard | 4:5 `aspect-product` | 160–300px wide | `(min-width:1280px) 296px, (min-width:1024px) 25vw, (min-width:640px) 33vw, 50vw` | `priority` for first row (first 2 on base, 4 on lg); rest lazy | 1200×1500 |
| PDP main image | 4:5 | 100vw base / 50vw lg (max ~640px) | `(min-width:1024px) 50vw, 100vw` | `priority` + `fetchPriority="high"` on first image; others lazy | 1600×2000 |
| PDP thumbs | 1:1 | 80px | `80px` | lazy | — |
| Zoom/lightbox | original | up to 2048px | `100vw` | load on open | — |
| Home hero | 16:9 lg / 4:5 base (art-direct via `<picture>` or two `Image`s with `hidden lg:block`) | full width | `100vw` | `priority`, `placeholder="blur"` (static import) | 2400×1350 / 1200×1500 |
| Category tile | 3:2 `aspect-category` | 140–260px | `categoryTile` | lazy (except above fold on Home lg) | 900×600 |
| Vendor banner | 4:1 (3:1 base) | full width | `100vw` | `priority` on store page | 1600×400 (2400×600 ideal) |
| Vendor logo | 1:1 | 48–96px | `96px` | eager on store page | 400×400 |
| Cart/checkout line | 1:1 | 64–80px | `80px` | lazy | — |
| Avatar | 1:1 | 24–40px | `40px` | lazy | 256×256 |

Rules:
- Always render inside an aspect-ratio box (`relative aspect-product`) with `fill` + `object-cover` → **CLS 0** for images.
- Placeholder: `bg-surface-sunken` box; for catalog images use a tiny `blurDataURL` (vendor uploads → worker generates 16px base64 LQIP; until available, color placeholder).
- `quality` 75 default; 85 for PDP main.
- Max 1 `priority` image per viewport region; never `priority` below the fold.
- Vendor image uploads: client-side downscale to ≤ 2400px longest edge and convert to WebP (quality 0.85) before presigned PUT — faster uploads and smaller S3 storage.
- `alt` required (vendor uploader enforces alt text; default `${title}`).

---

## 6. Fonts
- `next/font/google` for **Fraunces** and **Inter** → self-hosted, preloaded, `display: swap`, size-adjusted fallbacks (no CLS from font swap).
- Subset `latin` only (add `latin-ext` if vendor names need it — Greek/Turkish growers: consider `latin-ext`; Greek script is not needed for UI).
- Fraunces used only for display; Inter variable covers all weights in one file. Total font payload target ≤ 120KB.

---

## 7. Prefetching & navigation speed

| Where | What | How |
|---|---|---|
| All `<Link>`s in viewport | Route JS + RSC payload | Next default (production `prefetch` on viewport) — keep on for catalog; set `prefetch={false}` for long lists of dashboard table rows |
| ProductCard hover/focus (≥ 100ms) or touchstart | PDP data | `queryClient.prefetchQuery(['product', slug])` + `router.prefetch('/p/slug')` |
| Mega-menu open | Category pages for visible top-level links | `router.prefetch` on panel open |
| Search suggest highlighted item | That destination | `router.prefetch` on highlight |
| Cart drawer open | `/checkout/address` route + `GET /addresses` (if signed in) | prefetch |
| Checkout step 2 | Stripe.js (`@stripe/stripe-js` `loadStripe`) | start loading in background on step 2 so step 3 renders instantly |
| Listing "Next page" | next page data | prefetch when user scrolls to the last row |
| Dashboard sidebar hover | Route + primary list query | prefetch on hover |

Also: `<link rel="preconnect">` to the CDN image host and API origin; `dns-prefetch` for `js.stripe.com` on cart/checkout.

Respect `navigator.connection.saveData` / `effectiveType` in ('slow-2g','2g'): disable hover prefetch and secondary image hover-swap.

---

## 8. Resilience under load (graceful degradation)

- **Cached first**: catalog pages are ISR/CDN — if API is slow, users still browse. Client islands (stock, cart) time out at 8s with inline "Couldn't load — Try again".
- **Stale-while-revalidate in the client**: TanStack Query `staleTime` 30–60s for catalog queries, `gcTime` 5 min; `refetchOnWindowFocus` off for catalog, on for cart/orders.
- **Retries**: GETs retry 2× with exponential backoff (500ms, 1.5s) + jitter; mutations do not auto-retry (except idempotent cart PATCH with idempotency key).
- **429 handling**: read `Retry-After`; show inline "You're going a little fast" and disable the control for that duration. Debounce search suggest 200ms and cancel in-flight requests (`AbortController`) on new keystrokes.
- **Avoid thundering herds**: don't poll in the storefront; confirmation page polls `GET /orders/:id` every 2s up to 30s only; notifications poll every 60s only when tab visible (`document.visibilityState`).
- **Checkout first-class**: Stripe loaded lazily but early (step 2); double-submit guarded; on network failure after confirmPayment, show "Checking your payment status…" and query order instead of asking the user to pay again.
- **Error boundaries** per page segment (`error.tsx`) with copy from `USER_FLOWS.md §6.2` and a Retry that calls `reset()`.

---

## 9. Interaction responsiveness (INP)

- Keep event handlers < 50ms: filter changes update URL via `router.replace` inside `startTransition`; heavy lists use `useDeferredValue`.
- Virtualize long tables (> 100 rows) in dashboards (`@tanstack/react-virtual`); default page size 25.
- Don't block main thread with chart libraries on Overview: lazy-load charts (`next/dynamic`, `ssr:false`) with `ChartSkeleton`.
- Rich-text editor and image cropper in vendor product editor are dynamically imported.
- Animations: only `transform` and `opacity` (no animating `height` on large lists; use `grid-template-rows` 0fr→1fr trick for accordions). All durations from tokens so reduced-motion collapses them.

---

## 10. Measuring
- RUM: `useReportWebVitals` → send LCP/INP/CLS/TTFB with route template (`/p/[slug]`) and device class to the API/analytics endpoint (batched, `navigator.sendBeacon`).
- Synthetic: Lighthouse CI on each PR (Home, `/c/extra-virgin-olive-oil`, one PDP, `/cart`).
- Load: k6 scenarios (CI agent) should include the browse → PDP → add to cart → checkout quote path; UX target under 10k VUs: p95 API latency for `GET /products` ≤ 300ms, `POST /cart/items` ≤ 400ms so optimistic reconciliation stays invisible.
