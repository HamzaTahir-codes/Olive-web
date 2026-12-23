# Olivia Market — User Flows & UX Copy

> Owner: UI/UX. Screens in `PAGES.md`, components in `DESIGN_SYSTEM.md`, endpoints in `docs/API_CONTRACT.md`.
> Voice: warm, plain, confident; grower-centric. Sentence case everywhere. No exclamation marks in errors. Buttons = verb + noun ("Save address", not "Submit"). Money always formatted from cents (`$18.00`).

---

## 1. Guest browse → checkout (with login & cart merge)

```
[Land: Home / search / category]
   │  guest gets cart session: uuid in localStorage 'olivia-cart-session' → header x-cart-session
   ▼
[PDP] ── select variant ── Add to cart ──► optimistic badge +N, drawer opens (lg) / toast (<lg)
   │                                       POST /cart/items (x-cart-session)
   ▼                                        └─ fail → rollback + error toast
[Cart drawer] ── Checkout ──►  signed in? ──yes──────────────────────────────┐
                                  │no                                        │
                                  ▼                                          │
                       [Checkout gate: Sign in | Create account]             │
                          │ POST /auth/login or /auth/register              │
                          ▼                                                  │
                       POST /cart/merge (x-cart-session + Bearer)            │
                          │ merge rule (server): sum quantities per variant, │
                          │ clamp to stock; guest session cleared            │
                          ▼                                                  │
                       if quantities were clamped → warning Alert on step 1  │
                          ▼                                                  ▼
[1 Address] saved address (default preselected) or new form → Continue
   ▼        POST /checkout/quote {addressId|address}
[2 Shipping & review] per-vendor packages, coupon → POST /checkout/quote {couponCode}
   ▼
[3 Payment] POST /checkout → {orderId, clientSecret | mockPayment}
   │        Stripe Payment Element → stripe.confirmPayment (redirect: 'if_required')
   ├─ success → /checkout/confirmation/[orderId] (poll until PAID)
   ├─ requires_action (3DS) → Stripe modal → back to success/fail
   └─ card declined → inline error, stay on step 3, order stays PENDING_PAYMENT, retry with same clientSecret
```
Rules & edge cases:
- Cart session uuid created lazily on first add. After merge, delete local session id.
- Token refresh: on 401, call `POST /auth/refresh` once, retry; if it fails, keep the cart and send user to `/login?next=<current>`.
- Out-of-stock between add and checkout: quote returns error → highlight affected lines in step 2 with "Only 2 left — quantity updated" or "Sold out — removed from your order", require user to Continue again.
- Coupon invalid: inline under field (see §6.3). Coupon applies to one vendor → line "Applies to Kalamata Groves items".
- Leaving checkout: cart persists; abandoned `PENDING_PAYMENT` orders are not shown in Orders list until paid (or shown as "Awaiting payment" with "Complete payment" CTA — backend decides; UI supports both).
- Sign-in from header (not checkout) also triggers `POST /cart/merge` and a toast "We've added your saved cart items." only if the merge changed the count.

## 2. Vendor: sign-up → first sale

```
/sell landing ─ Start selling
   ├─ signed out → /register?next=/sell/apply (copy: "Create your account to open a store")
   ▼
① Apply: POST /vendor/apply {name, description, supportEmail, country}
   → Vendor PENDING, role VENDOR (refresh token/user so nav shows "Vendor dashboard")
   ▼
② Store profile: presign uploads (POST /uploads/presign kind logo|banner) → PUT to S3 → PATCH /vendor/me
   ▼
③ Payouts: POST /vendor/stripe/onboard → redirect to Stripe Express → return URL /sell/payouts?return=1
   → GET /vendor/stripe/status → connected | needs more info | skipped
   ▼
④ Pending approval screen (/sell/status). Vendor can already:
   - create products as DRAFT (/vendor/products/new) — publish disabled with reason
   - receives Notification + email on decision
   ▼ (Admin approves — §3)
Dashboard banner turns success: "You're approved. Publish your products to start selling." [Go to products]
   ▼
Publish product (needs: APPROVED, ≥1 image, ≥1 active variant with stock; payouts recommended)
   ▼
First order: Notification "New order #OM-…" + email; Orders nav badge "1"; Overview "Needs attention: 1 order to ship"
   ▼
Vendor order detail: Processing → enter carrier + tracking → Mark as shipped → customer emailed
   ▼
Delivered → payout scheduled (Payouts page shows Pending → Paid)
```
Celebrate once: first published product → toast "Your first product is live. Nice." First order → dashboard card "Your first order! Ship it within 2 days to keep customers happy."

## 3. Admin: vendor approval

```
Notification/badge "3 pending" → /admin/vendors?status=PENDING
   ▼
Open application (drawer/detail): store info, description, country, Stripe status, draft products, owner account age
   ├─ Approve → PATCH {status: APPROVED} (optional commissionPct) → toast "Kalamata Groves approved. They've been notified."
   │            → vendor notified; audit log entry vendor.approve
   ├─ Reject → modal: reason (required, shown to vendor) → PATCH {status: REJECTED} → toast
   └─ Ask for changes (v1: Reject with reason "Please update…"; vendor can re-apply via support)
Approved vendor later:
   └─ Suspend → confirm modal states impact → PATCH {status: SUSPENDED} → products hidden, store 404
      Reinstate → PATCH {status: APPROVED}
```
Checklist shown to admin in the drawer: ☐ Store name & description appropriate ☐ Products are olive-related ☐ Support email valid ☐ Stripe connected (recommended). Keyboard: J/K next/previous application (optional shortcut, documented in a `?` help popover).

## 4. Refunds

```
Customer: Order detail → "Need help with this order?" → Contact (mailto support / vendor support email)
          Before any package ships: [Cancel order] → confirm → POST /orders/:id/cancel → status CANCELLED, auto-refund
Admin:    /admin/orders/:id → [Refund order] → modal:
             Amount: $72.40 (full refund, v1)
             Reason ▾ (Damaged in transit · Not as described · Never arrived · Customer request · Other)
             Note (internal, optional)
             Type order number to confirm (only if total > $500)
             [Cancel] [Refund $72.40] danger
          → POST /admin/orders/:id/refund → loading "Refunding…" → status REFUNDED
          → toast "Refund of $72.40 issued. It can take 5–10 days to appear on the customer's statement."
          → customer Notification + email; vendor sees VendorOrder CANCELLED + payout adjusted; audit log refund.create
Errors:   Stripe failure → modal stays open, error Alert with Stripe message, [Try again]
```
Customer-facing refunded order: info Alert "Refunded $72.40 on Mar 9, 2026. Refunds usually appear within 5–10 business days."

## 5. Other micro-flows
- **Wishlist (signed out)**: tap ♡ → popover "Sign in to save favorites" [Sign in] [Create account]; after auth, the product is added automatically (store intent in `?next=` + `&wish=<productId>`).
- **Write review**: only from Delivered orders or PDP if purchased. Submit → optimistic append with "Pending" not needed (VISIBLE by default) → toast "Thanks for your review."; duplicate (unique per product/user) → offer "Edit your review" (future) / message "You've already reviewed this product."
- **Email verification**: non-blocking banner in account: "Confirm your email to get order updates. [Resend email]".
- **Session expired mid-form** (dashboards): keep form state in memory, show modal "Your session expired. Sign in again to save your changes." → re-auth in modal → retry save.

---

## 6. UX copy library

### 6.1 Empty states

| Where | Title | Body | Action(s) |
|---|---|---|---|
| Cart (drawer/page) | Your cart is empty | Fresh harvests are waiting. Start with our growers' favorites. | [Shop bestsellers] · [Browse categories] |
| Search, no results | No matches for “{q}” | Check the spelling or try a broader term like “kalamata” or “extra virgin”. | [Clear search] + popular categories chips |
| Listing, filters too narrow | No products match these filters | Try removing a filter or widening the price range. | [Clear all filters] |
| Category empty | Nothing here yet | Our growers are stocking this shelf. Check back soon. | [Browse all products] |
| Wishlist | Save what you love | Tap the heart on any product to keep it here for later. | [Explore products] |
| Orders | No orders yet | When you place an order, you'll be able to track it here. | [Start shopping] |
| Addresses | No saved addresses | Add an address to check out faster. | [Add address] |
| Notifications | You're all caught up | We'll let you know about orders, shipping and reviews. | — |
| Reviews on PDP | No reviews yet | Bought this? Share what you think with other olive lovers. | [Write a review] (if eligible) |
| Vendor store, no products | This store is getting ready | {Store} is preparing their first products. | [Browse other growers] |
| Vendor products | Add your first product | Products you create start as drafts. Publish them once your store is approved. | [Add product] |
| Vendor orders (tab New) | No new orders | New orders will appear here. We'll also email you. | [View all orders] |
| Vendor coupons | No coupons yet | Create a discount code to reward loyal customers. | [Create coupon] |
| Vendor payouts | No payouts yet | Payouts appear here after your first delivered order. | [Check Stripe status] (if not connected) |
| Vendor reviews | No reviews yet | Reviews from verified buyers will show up here. | — |
| Admin pending vendors | No applications waiting | New grower applications will appear here. | — |
| Admin audit log (filtered) | No activity found | Try a different date range or filter. | [Reset filters] |
| Table generic | Nothing to show | — | [Reset filters] |

### 6.2 Errors (pages & system)

| Situation | Copy |
|---|---|
| 404 page | **We couldn't find that page.** It may have moved or sold out. [Go to home] [Search products] |
| 404 product | **This product isn't available.** It may be sold out or no longer listed. [See similar products] |
| 404 store (suspended/unknown) | **This store isn't available right now.** [Browse growers] |
| 500 page | **Something went wrong on our side.** We've been notified. Please try again in a moment. [Try again] |
| 429 rate limited | **You're going a little fast.** Please wait a moment and try again. |
| 503 / maintenance | **We're pressing a fresh batch.** Olivia Market will be back shortly. |
| Offline (navigator.onLine false) | Banner: **You're offline.** We'll reconnect automatically. |
| Generic API failure (inline, retryable) | Couldn't load {thing}. [Try again] |
| 403 dashboard | **You don't have access to this page.** Sign in with a different account or go back. |
| Session expired | Your session expired. Please sign in again. |

### 6.3 Form & validation errors (inline, `text-danger-text`)

| Field / case | Copy |
|---|---|
| Required | Enter your {field label, lowercase}. (e.g. "Enter your email.") |
| Email format | Enter an email like name@example.com. |
| Email taken (register) | An account with this email already exists. [Sign in instead] |
| Wrong credentials | Email or password is incorrect. |
| Password rules | Use at least 8 characters, including a number. |
| Passwords don't match | Passwords don't match. |
| Reset token expired | This reset link has expired. [Send a new link] |
| ZIP / postal code | Enter a valid ZIP code. |
| Phone | Enter a phone number so the carrier can reach you. |
| Quantity > stock | Only {n} left in stock. |
| Coupon invalid | This code isn't valid. Check the spelling and try again. |
| Coupon expired | This code expired on {date}. |
| Coupon min subtotal | Add {amount} more to use this code. |
| Coupon usage limit | This code has reached its usage limit. |
| Payment declined | Your card was declined. Try another payment method. (append Stripe's message when more specific) |
| Payment generic | We couldn't process your payment. You haven't been charged. Please try again. |
| Store name taken | That store name is taken. Try adding your region, e.g. “{name} Crete”. |
| Description too short | Tell customers a bit more (at least {n} characters). |
| Price | Enter a price greater than $0. |
| Compare-at ≤ price | Compare-at price must be higher than the price. |
| SKU duplicate | This SKU is already used by another product. |
| Image too large / type | Use a JPG, PNG or WebP under 10 MB. |
| Image too small | This image is small and may look blurry. Use at least 1200 px. (warning, not blocking) |
| Tracking required | Add a tracking number so the customer can follow their package. |
| Refund reason | Choose a reason for the refund. |
| Reject reason | Tell the grower why (at least 20 characters). They'll see this message. |
| Error summary (long forms) | There are {n} problems with this form. (list of anchor links to fields) |

### 6.4 Toasts

| Event | Variant | Copy (title · body · action) |
|---|---|---|
| Added to cart | cart | Added to cart · {Product} — {variant} · [View cart] |
| Cart qty clamped | warning | Quantity updated · Only {n} {product} left. |
| Removed from cart | info | Removed {product}. · [Undo] |
| Cart merged after sign-in | info | We've added your saved cart items. |
| Add to cart failed | error | Couldn't add to cart · Please try again. |
| Saved to wishlist | success | Saved to wishlist · [View wishlist] |
| Removed from wishlist | info | Removed from wishlist. · [Undo] |
| Signed in | success | Welcome back, {firstName}. |
| Signed out | info | You've signed out. |
| Account created | success | Welcome to Olivia Market, {firstName}. Check your inbox to confirm your email. |
| Verification email sent | success | Email sent · Check your inbox for a confirmation link. |
| Password changed | success | Password updated. |
| Address saved / deleted | success / info | Address saved. / Address deleted. · [Undo] |
| Coupon applied | success | {CODE} applied · You saved {amount}. |
| Order cancelled | success | Order #{n} cancelled · Your refund is on its way. |
| Review submitted | success | Thanks for your review. |
| Copied | success | Copied to clipboard. |
| Vendor: product saved (draft) | success | Draft saved. |
| Vendor: product published | success | {Product} is live. · [View on store] |
| Vendor: inventory saved | success | Stock updated for {n} variants. |
| Vendor: order shipped | success | Marked as shipped. The customer has been emailed. |
| Vendor: coupon created | success | Coupon {CODE} created. |
| Vendor: Stripe connected | success | Payouts connected. You're ready to get paid. |
| Vendor: upload failed | error | Upload failed · {file} couldn't be uploaded. · [Retry] |
| Admin: vendor approved | success | {Store} approved. They've been notified. |
| Admin: vendor rejected | info | {Store} rejected. They've been notified. |
| Admin: vendor suspended | warning | {Store} suspended. Their products are hidden. · [Undo] (reinstate) |
| Admin: product blocked | warning | {Product} blocked. |
| Admin: review hidden | info | Review hidden. · [Undo] |
| Admin: refund issued | success | Refund of {amount} issued. |
| Admin: role changed | success | {Name} is now {role}. |
| Generic save error | error | Couldn't save changes · {server message or "Please try again."} · [Retry] |
| Network lost / restored | warning / success | You're offline. / You're back online. |

### 6.5 Confirmation dialogs

| Action | Title | Body | Buttons |
|---|---|---|---|
| Delete address | Delete this address? | {label} will be removed from your saved addresses. | Cancel · **Delete address** |
| Cancel order | Cancel order #{n}? | All items will be cancelled and you'll be refunded {total}. This can't be undone. | Keep order · **Cancel order** |
| Delete product (draft) | Delete {product}? | This draft and its images will be permanently deleted. | Cancel · **Delete product** |
| Archive product | Archive {product}? | It will be hidden from your store. You can restore it any time. | Cancel · **Archive** |
| Discard changes | Discard unsaved changes? | Your edits to {product} haven't been saved. | Keep editing · **Discard** |
| Suspend vendor | Suspend {store}? | {n} products will be hidden and new orders paused. The vendor will be notified. | Cancel · **Suspend store** |
| Refund | Refund {amount} to {customer}? | The payment will be returned to the original card. Vendor payouts are adjusted. | Cancel · **Refund {amount}** |
| Change user role | Make {name} an {role}? | {Role} users can {capabilities}. | Cancel · **Change role** |

### 6.6 Status & helper microcopy
- Stock: "In stock" · "Only {n} left" (≤5) · "Sold out".
- Shipping estimate: "Ships in {x}–{y} business days from {country}".
- Multi-vendor: "Items ship separately from each grower."
- Price tax line: "Taxes and shipping calculated at checkout."
- Verified purchase badge: "Verified purchase".
- Commission helper: "You earn {payout} after the 10% marketplace fee."
- Loading (sr-only / button): "Loading products…", "Adding…", "Saving…", "Processing payment…", "Refunding…".
