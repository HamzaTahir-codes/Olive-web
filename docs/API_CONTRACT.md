# API Contract v1 (Backend implements, Frontend consumes)

Base: `/api/v1`. JSON only. Errors: `{ "error": { "code": "STRING_CODE", "message": "human text", "details"?: any } }` with proper HTTP status.
Pagination: query `?page=1&limit=24` → `{ "data": [...], "meta": { "page", "limit", "total", "totalPages" } }`.
Money: integer **cents** (`priceCents`), currency `USD`.
Auth: `Authorization: Bearer <accessToken>` (15 min). Refresh token in httpOnly, Secure, SameSite=Lax cookie `refresh_token` (path `/api/v1/auth`, 30 days, rotated).
IDs: cuid strings. Timestamps: ISO 8601.

## Core data model (Prisma)
User(id, email unique, passwordHash, name, role CUSTOMER|VENDOR|ADMIN, emailVerified, avatarUrl, createdAt)
Address(id, userId, label, line1, line2, city, state, postalCode, country, phone, isDefault)
Vendor(id, ownerId→User unique, name, slug unique, description, logoUrl, bannerUrl, status PENDING|APPROVED|SUSPENDED|REJECTED, stripeAccountId, payoutsEnabled, commissionPct?, supportEmail, country, ratingAvg, ratingCount, createdAt)
Category(id, name, slug unique, parentId?, imageUrl, sortOrder)
Product(id, vendorId, categoryId, title, slug unique, description, origin (e.g. "Kalamata, Greece"), tags[], status DRAFT|ACTIVE|ARCHIVED|BLOCKED, ratingAvg, ratingCount, searchVector tsvector, createdAt, updatedAt)
ProductImage(id, productId, url, alt, sortOrder)
ProductVariant(id, productId, sku unique, name (e.g. "500ml"), priceCents, compareAtCents?, stock, weightGrams, isActive)
Cart(id, userId? unique, sessionId? unique) / CartItem(id, cartId, variantId, quantity)
Order(id, number unique human-readable, userId, status PENDING_PAYMENT|PAID|PARTIALLY_SHIPPED|SHIPPED|DELIVERED|CANCELLED|REFUNDED, subtotalCents, shippingCents, discountCents, taxCents, totalCents, shippingAddress Json, paymentIntentId, couponCode?, createdAt)
VendorOrder(id, orderId, vendorId, status PENDING|PROCESSING|SHIPPED|DELIVERED|CANCELLED, subtotalCents, commissionCents, payoutCents, trackingNumber?, carrier?) — an order is split per vendor
OrderItem(id, orderId, vendorOrderId, variantId, productTitle, variantName, priceCents, quantity)
Review(id, productId, userId, orderItemId?, rating 1-5, title, body, status VISIBLE|HIDDEN, createdAt) unique(productId,userId)
Wishlist(userId, productId)
Coupon(id, vendorId? (null = platform-wide), code unique, type PERCENT|FIXED, value, minSubtotalCents, maxUses, usedCount, startsAt, endsAt, isActive)
Payout(id, vendorId, amountCents, status PENDING|PAID|FAILED, stripeTransferId, periodStart, periodEnd)
Notification(id, userId, type, title, body, readAt?, createdAt)
AuditLog(id, actorId, action, entity, entityId, meta Json, createdAt)

## Endpoints
### Health
- `GET /health/live`, `GET /health/ready` (served at root, not under /api/v1; also mirrored at `/api/v1/health`)

### Auth
- `POST /auth/register` {email,password,name} → {user, accessToken}
- `POST /auth/login` {email,password} → {user, accessToken}
- `POST /auth/refresh` (cookie) → {accessToken, user}
- `POST /auth/logout`
- `POST /auth/forgot-password` {email} / `POST /auth/reset-password` {token,password}
- `POST /auth/verify-email` {token}
- `GET /me` → user ; `PATCH /me` {name, avatarUrl} ; `POST /me/change-password`

### Catalog (public, cached)
- `GET /categories` → tree
- `GET /products?q=&category=slug&vendor=slug&minPrice=&maxPrice=&origin=&rating=&sort=relevance|price_asc|price_desc|newest|rating&page=&limit=`
- `GET /products/:slug` → product + variants + images + vendor summary + category
- `GET /products/:slug/reviews?page=` ; `POST /products/:slug/reviews` (auth, purchased-only)
- `GET /vendors?page=` (approved only) ; `GET /vendors/:slug` ; `GET /vendors/:slug/products`
- `GET /search/suggest?q=` → [{type:'product'|'category'|'vendor', label, slug}]

### Cart (guest via `x-cart-session` header uuid, or authed user; merged on login via `POST /cart/merge`)
- `GET /cart` → {items:[{id, variant, product, quantity, lineTotalCents}], subtotalCents, itemCount}
- `POST /cart/items` {variantId, quantity} ; `PATCH /cart/items/:id` {quantity} ; `DELETE /cart/items/:id` ; `POST /cart/merge`

### Checkout & orders (auth)
- `POST /checkout/quote` {addressId|address, couponCode?} → {subtotalCents, shippingCents, discountCents, taxCents, totalCents, vendorBreakdown[]}
- `POST /checkout` {addressId|address, couponCode?} → {orderId, orderNumber, clientSecret (Stripe) | mockPayment:true}
- `POST /checkout/mock-confirm/:orderId` (only when Stripe mock mode)
- `POST /webhooks/stripe` (raw body, signature verified)
- `GET /orders` ; `GET /orders/:id` ; `POST /orders/:id/cancel` (only before shipping)
- `GET /addresses` ; `POST /addresses` ; `PATCH /addresses/:id` ; `DELETE /addresses/:id`
- `GET /wishlist` ; `POST /wishlist/:productId` ; `DELETE /wishlist/:productId`
- `GET /notifications` ; `POST /notifications/:id/read`

### Vendor portal (auth; role VENDOR, own resources only)
- `POST /vendor/apply` {name, description, supportEmail, country} → creates Vendor(PENDING), sets user role VENDOR
- `GET /vendor/me` ; `PATCH /vendor/me` (profile, logo, banner)
- `POST /vendor/stripe/onboard` → {url} ; `GET /vendor/stripe/status`
- `GET /vendor/products` ; `POST /vendor/products` ; `GET/PATCH/DELETE /vendor/products/:id`
- `POST /vendor/products/:id/variants` ; `PATCH/DELETE /vendor/variants/:id` ; `PATCH /vendor/inventory` [{variantId, stock}]
- `POST /uploads/presign` {contentType, kind:'product'|'logo'|'banner'|'avatar'} → {uploadUrl, publicUrl} (auth)
- `GET /vendor/orders?status=` ; `GET /vendor/orders/:id` ; `PATCH /vendor/orders/:id` {status, trackingNumber, carrier}
- `GET /vendor/coupons` ; `POST /vendor/coupons` ; `PATCH/DELETE /vendor/coupons/:id`
- `GET /vendor/payouts` ; `GET /vendor/analytics?range=7d|30d|90d` → {revenueCents, orders, avgOrderCents, topProducts[], series[{date, revenueCents, orders}]}
- `GET /vendor/reviews`

### Admin (role ADMIN)
- `GET /admin/stats` → platform KPIs + series
- `GET /admin/vendors?status=` ; `PATCH /admin/vendors/:id` {status, commissionPct}
- `GET /admin/products?status=` ; `PATCH /admin/products/:id` {status}
- `GET/POST /admin/categories` ; `PATCH/DELETE /admin/categories/:id`
- `GET /admin/orders` ; `GET /admin/orders/:id` ; `POST /admin/orders/:id/refund`
- `GET /admin/users` ; `PATCH /admin/users/:id` {role, disabled}
- `GET /admin/reviews` ; `PATCH /admin/reviews/:id` {status}
- `GET/POST /admin/coupons` (platform-wide)
- `GET /admin/audit-logs`

## Seed data (backend provides `npm run db:seed`)
admin@olivia.test / Admin123! ; vendor@olivia.test / Vendor123! (APPROVED store "Kalamata Groves") ; customer@olivia.test / Customer123!
≥ 4 vendors, 8 categories (Table Olives, Extra Virgin Olive Oil, Flavored Oils, Tapenades & Spreads, Olive Wood, Olive Oil Soap & Beauty, Gift Sets, Pantry), ≥ 40 products with variants & image URLs (use https://images.unsplash.com olive photos).
