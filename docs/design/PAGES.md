# Olivia Market — Pages & Wireframes

> Owner: UI/UX. Components referenced are specified in `DESIGN_SYSTEM.md`. Data shapes from `docs/API_CONTRACT.md`.
> Breakpoints (min-width): **sm 640 · md 768 · lg 1024 · xl 1280**. "base" = < 640.
> Wireframes show **lg/xl** unless labeled. Numbers in `( )` = content priority (1 = most important).

## 0. Route map (proposed for `apps/web`)

| Area | Route | Render | Layout |
|---|---|---|---|
| Storefront | `/` | ISR 60s | StoreLayout (Navbar + Footer) |
| | `/c/[...slug]` category, `/search?q=` | ISR 120s / SSR | StoreLayout |
| | `/p/[slug]` product | ISR 300s + client stock/price refresh | StoreLayout |
| | `/store/[slug]` vendor storefront, `/growers` vendor index | ISR 300s | StoreLayout |
| | `/cart` | CSR | StoreLayout |
| | `/checkout/address` → `/checkout/review` → `/checkout/payment` | CSR (auth) | CheckoutLayout (logo + stepper + "Secure checkout", no nav) |
| | `/checkout/confirmation/[orderId]` | SSR (auth) | CheckoutLayout |
| Account | `/account` (→ orders), `/account/orders`, `/account/orders/[id]`, `/account/addresses`, `/account/wishlist`, `/account/profile`, `/account/notifications` | CSR (auth) | AccountLayout (StoreLayout + side nav) |
| Auth | `/login`, `/register`, `/forgot-password`, `/reset-password?token=`, `/verify-email?token=` | static | AuthLayout (split: image + form) |
| Sell | `/sell` landing; `/sell/apply` → `/sell/profile` → `/sell/payouts` → `/sell/status` | static / CSR | StoreLayout / OnboardingLayout |
| Vendor | `/vendor` overview, `/vendor/products`, `/vendor/products/new`, `/vendor/products/[id]`, `/vendor/inventory`, `/vendor/orders`, `/vendor/orders/[id]`, `/vendor/coupons`, `/vendor/payouts`, `/vendor/reviews`, `/vendor/settings` | CSR (VENDOR) | DashboardShell |
| Admin | `/admin`, `/admin/vendors`, `/admin/vendors/[id]`, `/admin/products`, `/admin/categories`, `/admin/orders`, `/admin/orders/[id]`, `/admin/users`, `/admin/reviews`, `/admin/coupons`, `/admin/audit-log` | CSR (ADMIN) | DashboardShell (admin) |

Global responsive rules:
- Page container: `max-w-content mx-auto px-4 md:px-6 lg:px-8` (dashboards `max-w-wide`).
- Header: base–md two rows (56px + search 52px), lg+ single row 64px + category row 44px.
- Product grids: base 2 cols · sm 3 · lg 3 (with filter sidebar) / 4 (without) · xl 4 (with sidebar) / 5 (without). `gap-x-4 gap-y-8 md:gap-x-6 md:gap-y-10`.
- Sticky bottom action bars (PDP, cart, checkout) only < lg; use `pb-[env(safe-area-inset-bottom)]`.

---

## 1. Home `/`

```
┌───────────────────────────────── Navbar ─────────────────────────────────┐
├──────────────────────────────────────────────────────────────────────────┤
│ HERO (aspect 21:9 lg / 4:5 base, image right, copy left on cream)        │
│  overline: FROM GROVE TO TABLE                                           │
│  H1 display-xl: "Olives & oil, straight from the growers."              │
│  sub: Small-batch producers from Greece, Italy, Spain & beyond.          │
│  [Shop extra virgin oil] (accent lg)   [Meet the growers →] (link)       │
├──────────────────────────────────────────────────────────────────────────┤
│ Trust strip: ✓ Direct from 40+ growers · ✓ Harvest-dated oils ·          │
│              ✓ Secure checkout by Stripe · ✓ Free shipping options        │
├──────────────────────────────────────────────────────────────────────────┤
│ H2 Shop by category                                       [All →]        │
│ [EVOO][Table olives][Flavored][Tapenades][Olive wood][Soap&Beauty][Gifts][Pantry]
│  tiles 3:2 image + label overlay (gradient scrim for contrast)          │
├──────────────────────────────────────────────────────────────────────────┤
│ H2 New harvest  (tabs: New · Bestsellers · On sale)        [View all →]  │
│ [ProductCard][ProductCard][ProductCard][ProductCard][ProductCard]        │
├──────────────────────────────────────────────────────────────────────────┤
│ Editorial split: image 4:5 | "How to taste olive oil like a pro" + link  │
├──────────────────────────────────────────────────────────────────────────┤
│ H2 Featured growers                                         [All →]      │
│ [Vendor card: banner 4:1, logo, name, origin, ★4.8, "Visit store"] ×3    │
├──────────────────────────────────────────────────────────────────────────┤
│ Gift sets band (bg-canvas-subtle): 2–4 gift ProductCards + copy          │
├──────────────────────────────────────────────────────────────────────────┤
│ Sell-with-us banner (bg-primary, text-primary-fg): "Grow your olive      │
│ business with us." [Start selling] (accent)                              │
├──────────────────────────────────────────────────────────────────────────┤
│ Newsletter + Footer                                                      │
└──────────────────────────────────────────────────────────────────────────┘
```
Hierarchy: (1) hero value prop + primary CTA (2) categories (3) products (4) growers/trust (5) vendor acquisition.
Responsive:
- base: hero stacked (image 4:5 on top, max-h-[60svh]; copy below), CTA full-width; categories = horizontal scroll-snap row of 140px tiles; product rails = horizontal scroll-snap (2.3 cards visible) with "View all"; growers stacked.
- md: categories 4-col grid ×2 rows; rails 3 cards; hero 2-col 50/50.
- lg: hero 2-col 5/7; categories 8 across (or 4×2 at lg, 8×1 at xl); rails 4 cards (5 at xl) as grid, no scroll.
Data: `GET /categories`, `GET /products?sort=newest&limit=10`, `?sort=rating`, `GET /vendors?limit=3`. LCP = hero image (priority).

---

## 2. Category / Search listing `/c/[...slug]`, `/search?q=`

```
lg+:
│ Breadcrumbs: Home › Extra Virgin Olive Oil                                    │
│ H1 Extra Virgin Olive Oil                  (search: Results for “kalamata”)   │
│ 1–2 line category intro (text-fg-muted, max-w-prose)                          │
│ Subcategory chips: [All] [Greek] [Italian] [Spanish] [Early harvest]          │
├───────────────┬──────────────────────────────────────────────────────────────┤
│ FILTERS (w-   │ 124 products   Active: [Greece ×][$10–$30 ×]  Clear all  Sort ▾│
│ filter,sticky │──────────────────────────────────────────────────────────────│
│ top-header)   │ [Card][Card][Card][Card]                                      │
│ ▾ Category    │ [Card][Card][Card][Card]                                      │
│   ○ tree      │ [Card][Card][Card][Card]                                      │
│ ▾ Price       │  … 24 per page                                                │
│   [$min][$max]│                                                               │
│   presets     │ Pagination: ‹ Prev 1 2 3 … 6 Next ›                           │
│ ▾ Origin      │                                                               │
│   ☐ Greece 42 │                                                               │
│   ☐ Italy 31  │                                                               │
│   + Show more │                                                               │
│ ▾ Rating      │                                                               │
│   ◉ 4★ & up   │                                                               │
│ ▾ Grower      │                                                               │
│   ☐ search…   │                                                               │
└───────────────┴──────────────────────────────────────────────────────────────┘

base–md:
│ ‹ Olive Oil (back)                    │
│ H1 Extra Virgin Olive Oil             │
│ chips scroll →                        │
│ ┌ sticky z-sticky bar ───────────────┐│
│ │ [⚙ Filters (2)]   [Sort: Relevance▾]││
│ └────────────────────────────────────┘│
│ 124 products                          │
│ [Card][Card]                          │
│ [Card][Card]                          │
│ [ Load more (24 of 124) ]             │
Filter drawer (left, full-height, w-full sm:max-w-[22rem]):
│ Filters                         [×]   │
│ accordions (same groups)              │
│ ─────────────────────────────────────│
│ [Clear all]     [Show 124 products]   │  sticky footer; count updates live
```
Behavior:
- All filters map to `GET /products` params (`category, minPrice, maxPrice, origin, rating, vendor, sort, page, q`); URL is the state (shareable, back button works). Desktop: filters apply instantly (debounce price 500ms). Mobile drawer: staged, applied on "Show N products" (count via `limit=1` prefetch of meta.total).
- Sort options: Relevance (search only, default), Newest (category default), Price low→high, Price high→low, Top rated.
- While refetching: keep old grid at `opacity-60` + top progress bar; don't swap to skeleton (skeleton only on first load).
- Results announce via `aria-live="polite"`: "124 products".
- Zero results: EmptyState "No matches for “xyz”" + suggestions (remove a filter chip, popular categories, spelling hint from `/search/suggest`).
Responsive: base 2-col grid, `Load more`; sm 3-col; md 3-col still drawer; lg sidebar + 3-col; xl sidebar + 4-col.

---

## 3. Product detail `/p/[slug]`

```
lg+ (grid 12: gallery 7 cols | buy box 5 cols, buy box sticky top-[calc(header+24px)])
│ Breadcrumbs: Home › Table Olives › Kalamata PDO Olives                         │
├──────────────────────────────────────┬────────────────────────────────────────┤
│ ┌──┐ ┌──────────────────────────────┐│ KALAMATA GROVES ✓ (link)   overline    │
│ │t1│ │                              ││ H1 (display-sm) Kalamata PDO Olives     │
│ ├──┤ │     main image 4:5           ││ ★★★★½ 4.6 · 128 reviews · 📍Kalamata, GR│
│ │t2│ │     (click → lightbox zoom)  ││                                        │
│ ├──┤ │                              ││ $18.00  $24.00  [−25%]   (PriceTag lg)  │
│ │t3│ └──────────────────────────────┘│ Tax included at checkout · Ships in 2–3d│
│ └──┘ thumbs vertical (80px)          │                                        │
│                                      │ Size                                    │
│                                      │ (250g) (●500g) (1kg sold out)          │
│                                      │                                        │
│                                      │ Qty [− 1 +]   ● In stock · Only 4 left  │
│                                      │ [      Add to cart  — $18.00      ] lg  │
│                                      │ [♡ Save to wishlist] (secondary)        │
│                                      │                                        │
│                                      │ ┌ Vendor card ───────────────────────┐ │
│                                      │ │ (logo) Kalamata Groves ★4.8 (2.1k) │ │
│                                      │ │ Messinia, Greece · Since 2019      │ │
│                                      │ │ [Visit store]                       │ │
│                                      │ └────────────────────────────────────┘ │
│                                      │ ▸ Shipping & returns (disclosure)       │
├──────────────────────────────────────┴────────────────────────────────────────┤
│ Tabs: Description · Details · Reviews (128)                                    │
│  Description: rich text, max-w-prose                                           │
│  Details: Origin, Weight (variant.weightGrams), SKU, tags as chips             │
├────────────────────────────────────────────────────────────────────────────────┤
│ REVIEWS (#reviews) — always rendered below (tab links scroll to it on lg)      │
│ ┌ summary ────────┐  ┌ list ───────────────────────────────────────────────┐  │
│ │ 4.6 ★★★★½       │  │ ★★★★★ "Best olives outside Greece"                  │  │
│ │ 128 reviews     │  │ Maria K. · Verified purchase · Mar 2, 2026          │  │
│ │ 5★ ████████ 92  │  │ body text…                                          │  │
│ │ 4★ ███ 24       │  ├─────────────────────────────────────────────────────┤  │
│ │ …               │  │ …                                                   │  │
│ │ [Write a review]│  │ Sort: Most recent ▾        Pagination               │  │
│ └─────────────────┘  └─────────────────────────────────────────────────────┘  │
├────────────────────────────────────────────────────────────────────────────────┤
│ More from Kalamata Groves (rail) · You may also like (same category rail)       │
└────────────────────────────────────────────────────────────────────────────────┘

base–md:
│ ‹ Table Olives                 │
│ gallery: swipeable carousel    │ 4:5 full-bleed, dots "1/5", pinch/tap → fullscreen
│ vendor overline, H1, rating    │
│ PriceTag                       │
│ Variant pills (wrap)           │
│ Qty + stock                    │
│ [Add to cart] (inline, full)   │
│ Vendor card                    │
│ Accordions: Description, Details, Shipping & returns
│ Reviews (summary + 3 + "See all 128")
│ Rails                          │
│┌ sticky bottom bar (appears when inline Add-to-cart scrolls out of view) ┐│
││ $18.00 · 500g          [Add to cart] ││
│└───────────────────────────────────────┘│
```
Rules:
- Variant selection syncs to URL `?variant=<sku>`; price, compare-at, stock, image (if variant-specific) update without layout shift.
- Out-of-stock selected variant: CTA becomes disabled "Sold out" + secondary "Save to wishlist".
- Add to cart (optimistic): button → loading 0–300ms → success state "Added ✓" 1.5s, cart badge bumps, Cart drawer opens on lg+, toast with "View cart" on < lg (drawer would hide context). Error rolls back + error toast.
- "Write a review": only shown enabled for signed-in customers who purchased (`POST` returns 403 otherwise → helper text "Only verified buyers can review. Bought this? Sign in with the account you ordered with."). Opens Modal: RatingStars input, title, body (min 20 chars).
- SEO: `Product` + `AggregateRating` + `BreadcrumbList` JSON-LD.
Responsive: base/sm carousel; md 2-col (gallery 6/buy box 6, no sticky); lg 7/5 sticky buy box with vertical thumbs; xl same with wider gaps.

---

## 4. Cart drawer + Cart page

```
Cart drawer (right, w-full sm:max-w-drawer):
│ Your cart (3)                         [×]  │
│ ┌ progress: "You're $12 away from free shipping with Kalamata Groves" ▓▓▓░ ┐ (only if vendor shipping threshold known)
│ ─────────────────────────────────────────── │
│ Sold by Kalamata Groves                      │  grouped by vendor (overline)
│ [img80] Kalamata PDO Olives          $36.00 │
│         500g · $18.00 each                  │
│         [− 2 +]               Remove        │
│ ─────────────────────────────────────────── │
│ Sold by Lesvos Oils                          │
│ [img80] Early Harvest EVOO 500ml     $28.00 │
│ ─────────────────────────────────────────── │
│ (sticky footer)                              │
│ Subtotal                            $64.00   │
│ Shipping & taxes calculated at checkout      │
│ [        Checkout        ] (primary lg)     │
│ [View cart] (secondary)  · Continue shopping│
```
Cart page `/cart` (lg: 8/4 split; summary sticky):
```
│ H1 Your cart (3 items)                                                  │
├─────────────────────────────────────────────┬───────────────────────────┤
│ Vendor group: Kalamata Groves ✓  Ships 2–3d │ Order summary              │
│  [img] title / variant / unit price         │ Subtotal          $64.00   │
│        [− 2 +]  Remove · Save for later     │ Shipping      at checkout  │
│                                 $36.00      │ Coupon [code    ][Apply]   │
│ Vendor group: Lesvos Oils                   │ ───────────────────────── │
│  …                                          │ Estimated total   $64.00   │
│                                             │ [Checkout] primary lg      │
│                                             │ 🔒 Secure payment by Stripe│
│ You might also like (rail)                  │                            │
```
- Qty changes optimistic (`PATCH /cart/items/:id`), line total & subtotal update instantly, debounce 400ms per line; failure (e.g. stock) → revert + inline `danger-text` under line: "Only 2 left — we updated your quantity."
- Remove → line collapses (height transition) + toast "Removed Kalamata PDO Olives." with **Undo** (re-POST).
- Empty cart: EmptyState (see copy) + category tiles.
- Multi-vendor note under summary: "Items ship separately from each grower."
Responsive: base page = stacked lines then summary; sticky bottom bar "Total $64.00 · [Checkout]". Drawer full-width < sm.

---

## 5. Checkout (Address → Shipping & review → Payment)

CheckoutLayout: minimal header (logo, "Secure checkout 🔒", "Back to cart"), Stepper, two-column body on lg (form 7 / summary 5 sticky); base: summary collapsed into an accordion bar at top "Show order summary ▾ $72.40".

Step 0 — guest gate (if not signed in, at `/checkout/address`):
```
│ How would you like to check out?                     │
│ ┌ Sign in ───────────────┐  ┌ New here? ────────────┐│
│ │ email / password       │  │ Create an account to  ││
│ │ [Sign in & continue]   │  │ track orders.         ││
│ │ Forgot password?       │  │ [Create account]      ││
│ └────────────────────────┘  └───────────────────────┘│
│ Your cart will be saved to your account.             │
```
(API requires auth for checkout; inline register = name, email, password on one screen. Cart merges via `POST /cart/merge` — see USER_FLOWS §1.)

Step 1 — Address:
```
│ ① Address ─── ② Shipping & review ─── ③ Payment                       │
│ H2 Where should we send it?                                           │
│ Saved addresses (radio cards):                                        │
│  (●) Home — 12 Elm St, Austin TX 78701 · Default   [Edit]             │
│  ( ) Work — …                                                          │
│  ( ) + Add a new address                                               │
│ [new address form: Full name, Phone, Country▾, Address line 1,        │
│  line 2 (optional), City, State▾, ZIP; ☐ Save to my addresses]        │
│ [Continue to shipping] primary lg                                     │
```
Step 2 — Shipping & review (`POST /checkout/quote`):
```
│ Shipping to: Home — 12 Elm St…  [Change]                              │
│ Package 1 of 2 · Kalamata Groves      Shipping $6.00 · Arrives Mar 8–10│
│   [img] Kalamata PDO Olives 500g ×2                         $36.00    │
│ Package 2 of 2 · Lesvos Oils          Shipping $4.40                  │
│   [img] Early Harvest EVOO ×1                               $28.00    │
│ Coupon: [ OLIVE10 ][Apply]  → ✓ OLIVE10 applied −$6.40 [Remove]       │
│ [Continue to payment]                                                 │
Summary (right): Subtotal 64.00 · Shipping 10.40 · Discount −6.40 · Tax 4.40 · Total $72.40
```
Step 3 — Payment (`POST /checkout` → Stripe Payment Element with `clientSecret`):
```
│ H2 Payment                                                            │
│ [ Stripe Payment Element (card, Apple/Google Pay) ]                   │
│ Billing address ☑ Same as shipping                                    │
│ By placing your order you agree to the Terms & Privacy Policy.        │
│ [ Place order · $72.40 ] primary lg (loading: "Processing payment…")  │
│ 🔒 Payments are encrypted and processed by Stripe.                    │
```
Rules: call `POST /checkout` when entering step 3 (creates the `PENDING_PAYMENT` order and returns `clientSecret` for the Payment Element); "Place order" then confirms the PaymentIntent via Stripe.js. If the cart/address/coupon changes after that, go back to step 2 and re-quote. Send an idempotency key per attempt. Mock mode shows a "Test payment" panel with [Pay (mock)] calling `/checkout/mock-confirm/:orderId`. Payment errors inline above button (Stripe message) + focus. Prevent double submit. Price changes between quote and checkout → warning Alert "Prices updated since you started checkout" with new total.
Responsive: base single column, sticky bottom CTA, summary accordion; lg two columns.

---

## 6. Order confirmation `/checkout/confirmation/[orderId]`
```
│        ✓ (success circle 64px)                                          │
│  H1 Thank you, Maria! Your order is confirmed.                         │
│  Order #OM-24-10392 · Confirmation sent to maria@…                     │
│  ┌ What happens next ───────────────────────────────────────────────┐  │
│  │ ① Growers pack your items (1–2 days) ② Each package ships        │  │
│  │ separately with tracking ③ Delivered — leave a review!           │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│  Packages (per VendorOrder): vendor, items, status badge "Processing"   │
│  Shipping address · Payment (Visa •• 4242) · Totals breakdown          │
│  [View order] primary   [Continue shopping] secondary                  │
```
If status still `PENDING_PAYMENT` (webhook lag): show info Alert "Confirming your payment… this usually takes a few seconds" and poll `GET /orders/:id` every 2s up to 30s. Clears cart badge. Max width `max-w-narrow`.

---

## 7. Account

AccountLayout: lg+ left nav (w-56): Orders · Wishlist · Addresses · Profile · Notifications (badge unread) · Sign out. < lg: horizontal scrollable Tabs under H1 "My account".

### 7.1 Orders `/account/orders`
```
│ H1 Orders            Filter: [All ▾]  (status)                               │
│ ┌──────────────────────────────────────────────────────────────────────────┐│
│ │ #OM-24-10392 · Placed Mar 3, 2026 · $72.40        [Shipped] badge         ││
│ │ [img][img][img] +2 more        2 packages · 1 delivered                  ││
│ │ [View order] [Track package] [Buy again]                                 ││
│ └──────────────────────────────────────────────────────────────────────────┘│
│ Pagination                                                                    │
```
Order cards (not table) at all sizes. Empty: see copy.

### 7.2 Order detail `/account/orders/[id]`
```
│ ‹ Orders   H1 Order #OM-24-10392          [Shipped]   Placed Mar 3, 2026      │
│ ┌ Package 1 · Kalamata Groves ─────────────────── [Shipped] ──────────────┐  │
│ │ Timeline: ● Placed ─ ● Paid ─ ● Processing ─ ● Shipped ─ ○ Delivered     │  │
│ │ USPS · 9400 1000 0000 0000 0000 00 [Track ↗] [Copy]                     │  │
│ │ [img] Kalamata PDO Olives · 500g · ×2 · $36.00   [Write a review]       │  │
│ └──────────────────────────────────────────────────────────────────────────┘  │
│ ┌ Package 2 · Lesvos Oils ───────── [Processing] ┐                            │
│ Right column (lg): Shipping address · Payment · Summary (sub, ship, disc, tax,│
│ total) · [Cancel order] (danger-ghost; only if no package shipped) · Help link │
```
Cancel → confirm modal → `POST /orders/:id/cancel`. Refunded orders show info Alert with refund amount/date.

### 7.3 Addresses `/account/addresses`
Grid of address cards (base 1 col, md 2, xl 3): label, name, lines, phone, "Default" badge; actions Edit (modal form), Delete (confirm), "Set as default". "+ Add address" dashed card first.

### 7.4 Wishlist `/account/wishlist`
Product grid (same ProductCard, heart filled; removing = optimistic with Undo toast). Sold-out items show "Sold out" + "Notify me" (future). Empty state copy.

### 7.5 Profile `/account/profile`
Sections (Cards, `max-w-narrow`): Personal info (avatar upload 96px, name, email read-only with "verified" badge / "Resend verification") · Password (current, new, confirm; strength meter) · Appearance (System/Light/Dark radio) · Danger zone (Delete account — contact support link).

### 7.6 Notifications `/account/notifications`
List: unread dot (`bg-primary` 8px + sr "Unread"), icon by type, title (bold if unread), body, relative time ("2h ago", `<time datetime>`). Click → mark read (`POST /notifications/:id/read`) + navigate. Header action "Mark all as read". Group by Today / This week / Earlier.

Responsive: all account pages single column < lg; tabs nav scrolls horizontally.

---

## 8. Auth pages (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`)
```
lg+: split 50/50
┌───────────────────────────────┬─────────────────────────────────┐
│ full-height image (olive grove│  Logo                           │
│ at golden hour), quote overlay│  H1 Welcome back                │
│ "Every bottle has a grower."  │  Email [                    ]   │
│                               │  Password [            ] [👁]   │
│                               │  Forgot password?        (link) │
│                               │  [ Sign in ] primary lg block   │
│                               │  ─── New to Olivia Market? ───  │
│                               │  [ Create an account ] secondary│
└───────────────────────────────┴─────────────────────────────────┘
base–md: image hidden (or 120px banner), form centered max-w-form, px-4.
```
- Register: Name, Email, Password (≥8 chars, live checklist: "8+ characters", "a number"), ☐ "Email me harvest news" (unchecked), Terms line. After success → verify-email notice banner (non-blocking) and redirect to `?next=` or `/`.
- Errors: wrong credentials → Alert above form "Email or password is incorrect." (never say which). Rate limited (429) → "Too many attempts. Try again in a few minutes."
- Forgot: email → always success message "If an account exists for that email, we've sent a reset link." Reset: new password + confirm → success → login.
- `?next=` preserved through all auth pages. `autocomplete` attributes set (`email`, `current-password`, `new-password`, `name`).

---

## 9. Vendor storefront `/store/[slug]`
```
│ Banner 4:1 (base 3:1), bg-surface-sunken fallback                        │
│ ┌logo 96px (overlaps banner -mt-12, ring-4 ring-canvas)                  │
│ │ H1 Kalamata Groves ✓ Verified grower                                   │
│ │ 📍 Messinia, Greece · ★ 4.8 (2,140 reviews) · 64 products · Since 2019 │
│ │ [Share]                                                                │
│ Tabs: Products · About · Reviews                                         │
│ Products: category chips + sort + grid (same as listing, no sidebar on lg;│
│   filter drawer button at all sizes)                                     │
│ About: description (prose), support email (mailto), shipping policy      │
│ Reviews: aggregated product reviews for this vendor                       │
```
Data: `GET /vendors/:slug`, `GET /vendors/:slug/products`. Suspended vendor → 404 page "This store isn't available right now."
Responsive: logo 64px + centered text < md; grid 2/3/4/5 cols per global rule.

---

## 10. "Sell with us" `/sell` + onboarding

### 10.1 Landing
```
│ HERO (bg-primary, text-primary-fg; image right)                        │
│ overline FOR GROWERS & MAKERS                                          │
│ H1 display-lg "Sell your harvest to olive lovers everywhere."          │
│ sub: "Open your store in minutes. We handle payments, you keep 90%."   │
│ [Start selling] accent lg   [How it works ↓] link (text-primary-fg)    │
├────────────────────────────────────────────────────────────────────────┤
│ Value props (3 cols): Fair 10% commission · Payouts via Stripe ·       │
│                       Built-in audience of olive lovers                │
├────────────────────────────────────────────────────────────────────────┤
│ How it works: ① Apply ② Set up your store ③ Connect payouts ④ Get      │
│   approved & start selling (stepper visual, horizontal lg / vertical)  │
├────────────────────────────────────────────────────────────────────────┤
│ Fee calculator: Sale price [$24] → You earn $21.60 (live)              │
├────────────────────────────────────────────────────────────────────────┤
│ Grower testimonials (2–3 cards with logo, quote, name)                 │
├────────────────────────────────────────────────────────────────────────┤
│ FAQ (accordion): Who can sell? What does it cost? How do payouts work? │
│ How long does approval take? Do I handle shipping?                     │
├────────────────────────────────────────────────────────────────────────┤
│ Final CTA band: [Start selling]                                        │
```
"Start selling" → `/register?next=/sell/apply` if signed out; else `/sell/apply`. Existing vendors → "Go to your dashboard".

### 10.2 Onboarding stepper (OnboardingLayout: logo, Stepper, `max-w-narrow` card, "Save & exit")
```
① Apply ── ② Store profile ── ③ Payouts ── ④ Approval

① Apply (/sell/apply → POST /vendor/apply)
│ Store name [            ]  → slug preview: olivia.market/store/kalamata-groves ✓ available
│ What do you sell? (description, 50–500 chars, counter)
│ Support email [            ] (prefilled with account email)
│ Country ▾
│ ☐ I agree to the Seller Terms & 10% commission
│ [Continue] primary

② Store profile (/sell/profile → PATCH /vendor/me)
│ Logo uploader (square, ≥400px) · Banner uploader (4:1, ≥1600×400) with live preview of storefront header
│ Long description (rich text: bold, italic, lists)
│ [Back]  [Continue]   · "Skip for now" link (can finish later)

③ Payouts (/sell/payouts → POST /vendor/stripe/onboard → redirect to Stripe)
│ Illustration + "Get paid with Stripe"
│ bullets: secure, payouts every 7 days, bank account in your country
│ [Connect with Stripe ↗] primary lg   (returns to /sell/payouts?return=1 → GET /vendor/stripe/status)
│ States: not started · in progress ("Stripe needs a few more details" [Continue on Stripe]) · ✓ connected
│ "I'll do this later" link → step 4 (approval can proceed; publishing gated on payoutsEnabled)

④ Approval (/sell/status)
│ PENDING: Clock icon, "Your application is under review" · usually 1–2 business days ·
│   checklist: ✓ Application ✓ Store profile ✓/○ Payouts · meanwhile: [Add your first products] (saved as Draft)
│ APPROVED: success, "You're approved!" [Go to dashboard] [Publish products]
│ REJECTED: danger Alert with reason (from audit/meta if provided) + [Contact support]
```
Responsive: stepper collapses to "Step 2 of 4" + progress bar on < md; form full width.

---

## 11. Vendor dashboard (DashboardShell)

Global: status banner under topbar — PENDING (warning: "Your store is under review. You can prepare products; they'll go live after approval."), payouts not enabled (info: "Connect Stripe to receive payouts." [Finish setup]), SUSPENDED (danger: "Your store is suspended. Products are hidden." [Contact support]).

### 11.1 Overview `/vendor`
```
│ H1 Good morning, Eleni              Range: (7d)(●30d)(90d)  [View store ↗]  │
│ [Revenue $12,480 ▲12%] [Orders 214 ▲4%] [Avg order $58.31 ▼2%] [To ship 6] │ stat cards 4-col
│ ┌ Revenue & orders (area+bar chart, series) ──────────┐ ┌ Needs attention ──┐│
│ │                                                      │ │ 6 orders to ship  ││
│ │                                                      │ │ 3 low-stock SKUs  ││
│ └──────────────────────────────────────────────────────┘ │ 2 new reviews     ││
│ ┌ Top products (table: img, title, units, revenue) ┐ ┌ Recent orders (5) ──┐ │
```
Data: `GET /vendor/analytics?range=`. Responsive: stats 2×2 < lg, 1 col < sm (horizontal scroll-snap allowed); chart full width; side cards stack below.

### 11.2 Products `/vendor/products`
```
│ H1 Products (64)                                  [Import CSV]? [+ Add product]│
│ Tabs: All · Active · Draft · Archived · Blocked                               │
│ [Search products…]  Category ▾  Stock ▾                                       │
│ ☐ | Product (img+title+SKU count) | Status | Price | Stock | Updated | ⋯       │
│ ☐ | Kalamata PDO Olives 3 variants | Active | $12–$32 | 140 | 2d ago | ⋯      │
```
Row actions: Edit, Duplicate, View on store, Archive, Delete (Draft only). Bulk: Activate, Archive. Blocked rows show tooltip reason. < md: card list.

### 11.3 Product editor `/vendor/products/new`, `/[id]`
```
│ ‹ Products   H1 Kalamata PDO Olives [Draft]       [Preview] [Save draft] [Publish]│ sticky header
├──────────────────────────────────────────────┬──────────────────────────────────┤
│ Card: Basics                                  │ Card: Status                      │
│  Title · Description (rich text) · Origin     │  (●) Active ( ) Draft ( ) Archived│
│ Card: Images                                  │ Card: Organization                │
│  ImageUploader (drag reorder, alt text,       │  Category ▾ (tree select)         │
│  first = cover, 4:5 crop guide)               │  Tags (chip input)                │
│ Card: Variants                                │ Card: Search preview              │
│  ┌ Name  | SKU      | Price | Compare-at | Stock | Weight(g) | Active | ⋯ ┐   │  title/url/description snippet │
│  │ 250g  | KAL-250  | 12.00 |            | 40    | 260       | ●      |   │   │                                │
│  │ 500g  | KAL-500  | 18.00 | 24.00      | 80    | 510       | ●      |   │   │                                │
│  └ [+ Add variant] ───────────────────────────────────────────────────────┘   │
```
- Inline-editable variant table (each cell an input, Tab moves across), validation: price > 0, compare-at > price, unique SKU (server error mapped to cell). < md: each variant is a collapsible card.
- Unsaved changes guard (beforeunload + route-change confirm). Autosave drafts every 30s with "Saved · just now" indicator.
- Publish disabled until vendor APPROVED, ≥1 image, ≥1 active variant; show checklist of what's missing.
- Layout: lg 8/4 columns; < lg single column with Status card first.

### 11.4 Inventory `/vendor/inventory`
Flat variant table: Product · Variant · SKU · Stock (number input, inline) · Status (In stock / Low ≤5 / Out). Changes queue up; sticky bottom bar "3 changes · [Discard] [Save changes]" → `PATCH /vendor/inventory` (batch). Filter: Low stock / Out of stock. Keyboard: Up/Down moves between stock inputs.

### 11.5 Orders `/vendor/orders`
Tabs by status with counts: New · Processing · Shipped · Delivered · Cancelled. Table: Order # · Date · Customer (first name + city) · Items · Payout ($ after commission) · Status · ⋯. Default sort oldest New first ("ship by" urgency chip if > 2 days).

### 11.6 Order detail `/vendor/orders/[id]`
```
│ ‹ Orders  H1 Order #OM-24-10392 · Package for Kalamata Groves  [Processing]  │
│ ┌ Items ─────────────────────────────┐ ┌ Fulfillment ─────────────────────┐ │
│ │ img · title · variant · qty · price│ │ Status: New → Processing → Shipped│ │
│ │ Subtotal $36.00                    │ │ Carrier ▾ (USPS/UPS/FedEx/DHL/Other)│
│ │ Commission (10%) −$3.60            │ │ Tracking # [                    ] │ │
│ │ Your payout $32.40                 │ │ [Mark as shipped] primary          │ │
│ └────────────────────────────────────┘ │ [Print packing slip]               │ │
│ ┌ Ship to ───────────┐ ┌ Timeline ───┐ │ [Cancel package] danger-ghost      │ │
```
`PATCH /vendor/orders/:id {status, trackingNumber, carrier}`. "Mark as shipped" requires carrier + tracking (validated); confirmation toast "Marked as shipped. The customer has been emailed." Shipped state shows tracking with edit link.

### 11.7 Coupons `/vendor/coupons`
Table: Code (mono, copy button) · Type/value ("15%" / "$5 off") · Min subtotal · Usage "12 / 100" with mini bar · Active window · Status (Active / Scheduled / Expired / Disabled) · ⋯. Create/edit in Drawer: code (auto-generate button, uppercase), type radio cards (Percent / Fixed), value, min subtotal, max uses, start/end date pickers, active switch. Preview line: "Customers save 15% on orders over $40 from your store."

### 11.8 Payouts `/vendor/payouts`
Top: Stripe status card (Connected ✓ / Action required) + "Next payout (est.) $1,204.30 on Mar 14". Table: Period · Amount · Status (Pending/Paid/Failed) · Stripe transfer ID (mono, truncated) · Date. Failed → danger row note "Update your bank details in Stripe" [Open Stripe ↗].

### 11.9 Reviews `/vendor/reviews`
List of review cards: product thumb + title, stars, title/body, customer first name, date, status. Filter by rating, product. (Vendor reply = future; show nothing.) Summary at top: avg rating, distribution bars.

### 11.10 Store settings `/vendor/settings`
Tabs: Store profile (name, slug read-only after approval, description, logo, banner, support email, country) · Payouts (Stripe status) · Shipping (rates/policy text — placeholder if API lacks) · Account (link to /account/profile). Save bar sticky when dirty.

Responsive (all vendor pages): sidebar drawer < lg; tables → cards < md; page header actions collapse into a "⋯" menu < sm except the primary action which stays as icon+label button.

---

## 12. Admin dashboard (DashboardShell, admin nav)

### 12.1 Overview `/admin`
Stat cards (6, 3×2 on lg, 2×3 md, 1 col base): GMV · Orders · Platform commission · Active vendors · New customers · Pending approvals (warning tint, links to queue). Chart: GMV & orders series (`GET /admin/stats`). Panels: "Vendor approvals waiting" (top 5 with Approve/Review), "Flagged reviews", "Recent large orders".

### 12.2 Vendor approvals `/admin/vendors` (+ `/admin/vendors/[id]`)
Tabs: Pending (default, count) · Approved · Suspended · Rejected. Table: Store (logo+name+slug) · Owner email · Country · Applied · Stripe (✓ / ✕) · Products · Status · Actions.
Detail page/drawer: application info, storefront preview (banner/logo/description), Stripe status, products (drafts), commission override input (`commissionPct`, placeholder "Default 10%"). Actions: [Approve] primary, [Reject] danger (modal requires reason, min 20 chars), [Suspend] for approved (confirm with consequence: "Hides 64 products and pauses new orders"). → `PATCH /admin/vendors/:id`.

### 12.3 Products moderation `/admin/products`
Tabs by status (Active · Draft · Archived · Blocked). Table: Product · Vendor · Category · Price range · Rating · Created · Status. Action: Block (modal reason) / Unblock. Quick view drawer with gallery & description.

### 12.4 Categories `/admin/categories`
Tree editor: nested list with drag handles (and keyboard "Move up/down/indent/outdent" buttons), each node: image thumb, name, slug, product count, sortOrder, ⋯ (Edit, Add child, Delete — blocked if has products: "Move 12 products first"). Edit in Drawer: name, slug (auto from name), parent (tree select), image upload.

### 12.5 Orders `/admin/orders` (+ detail)
Filters: status, date range, vendor, search by order # / email. Table: Order # · Date · Customer · Vendors (count/avatars) · Total · Status. Detail: same as customer detail + per-VendorOrder commission/payout breakdown, Stripe PaymentIntent ID (copy), timeline, [Refund order] danger → modal: full refund (partial = future), amount shown, reason select + note, confirm typing order number for > $500. `POST /admin/orders/:id/refund`.

### 12.6 Users `/admin/users`
Table: Name/email · Role (badge) · Verified · Orders · Joined · Status (Active/Disabled). Actions: Change role (select with confirm), Disable/Enable (confirm). Cannot demote yourself (disabled + tooltip).

### 12.7 Reviews `/admin/reviews`
Tabs: Visible · Hidden. Card list (product, rating, body, author, date). Actions: Hide / Restore. Bulk hide. Filter by rating ≤2 ("Low ratings").

### 12.8 Coupons `/admin/coupons`
Platform-wide coupons: same UI as vendor coupons, plus "Platform-wide" badge.

### 12.9 Audit log `/admin/audit-log`
Compact table (`h-10`): Time (absolute + relative tooltip) · Actor · Action (`vendor.approve`, mono badge) · Entity (`Vendor · Kalamata Groves` link) · Details (expand row → pretty JSON `meta` in `bg-surface-sunken rounded-md font-mono text-xs`). Filters: actor, action, entity type, date range. Read-only; export CSV (future).

Responsive (admin): optimized for lg+; md usable (sidebar drawer, horizontal-scroll tables with sticky first column); base supports read + key actions (approve vendor, refund) via card lists.
