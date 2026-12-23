# Olivia Market - end-to-end tests (Playwright)

This is a standalone package. It is **not** an npm workspace, because the root workspaces only cover `apps/*` and `packages/*`.

| Spec | Flow |
|---|---|
| `specs/browse-and-cart.spec.ts` | Home -> "Table Olives" category -> product. Search. Guest add-to-cart, and the cart survives a reload. |
| `specs/checkout.spec.ts` | A guest adds to the cart and starts checkout, is asked to sign in as `customer@olivia.test`, the cart is merged, then fills in the address, places the order with the **mock** payment and sees the confirmation. The order is then verified through the API. |
| `specs/vendor-product.spec.ts` | `vendor@olivia.test` (Kalamata Groves) goes to Products -> Add product, fills in details and a variant, saves, and the product shows in the list and in the API. |
| `specs/admin-approve-vendor.spec.ts` | A new applicant is created through the API (`/auth/register` + `/vendor/apply`, PENDING). `admin@olivia.test` approves it in Admin -> Vendors. The test then checks the vendor is APPROVED and that `GET /vendors/:slug` returns 200. |

Selectors use **roles and accessible names only** (`getByRole`, `getByLabel`), with no CSS classes or test IDs. The tests therefore double as a basic accessibility contract for the web app.

## Running locally

```bash
# 1. Start the stack (from the repo root) and seed it
docker compose up -d
docker compose exec api npm run db:seed        # or: npm run db:seed -w @olivia/api

# 2. Install and run the tests
cd tests/e2e
npm ci
npx playwright install --with-deps chromium
npm test                                        # all browser projects
npm run test:chromium                           # the project CI runs
npm run test:headed                             # watch it run
npm run test:ui                                 # Playwright UI mode
npm run report                                  # open the last HTML report
```

| Env var | Default | Purpose |
|---|---|---|
| `E2E_BASE_URL` | `http://localhost` | Public entry point (NGINX LB): web at `/`, API at `/api/v1` |
| `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` | `admin@olivia.test` / `Admin123!` | Seeded admin |
| `E2E_VENDOR_EMAIL` / `E2E_VENDOR_PASSWORD` | `vendor@olivia.test` / `Vendor123!` | Seeded approved vendor |
| `E2E_CUSTOMER_EMAIL` / `E2E_CUSTOMER_PASSWORD` | `customer@olivia.test` / `Customer123!` | Seeded customer |
| `E2E_WAIT_TIMEOUT_MS` | `120000` | How long global setup waits for the stack to be ready |

The checkout test needs the API in Stripe **mock mode**, which means leaving `STRIPE_SECRET_KEY` unset.

## In CI

The `e2e` job in `.github/workflows/ci.yml` does the following:

1. Starts Postgres 16 and Redis 7 service containers.
2. Runs `db:deploy` and `db:seed`.
3. Builds and starts the API on port 4000.
4. Builds and starts the web app on port 3000. The API starts first so that SSG pages can fetch data.
5. Puts `ci/nginx.conf` in front of both on port **8080**, routing `/` to web and `/api/` to the API, the same as production.
6. Runs `playwright test --project=chromium`.

The HTML report, traces, videos and server logs are uploaded as artifacts.

## UI contract the web app must satisfy

These tests assume the following accessible UI:

- **Login** at `/login`, which honours `?next=` or redirects back after sign-in. It has fields labelled "Email" and "Password" and a button named "Sign in" or "Log in".
- **Header** (`banner` landmark): a search box (`searchbox` role, or something labelled "Search"), a cart link or button whose name contains "Cart" (and the item count once the cart has items), and category links such as "Table Olives".
- **Listing**: product cards are links that contain a heading.
- **Product page** at `/products/:slug`: an `h1` with the product title and an "Add to cart" button. If there's a variant picker, it uses radios named after the variant. Feedback after adding goes in a `status` region, or the cart count updates.
- **Cart**: shows product titles and has a "Checkout" link or button. A guest who starts checkout is sent to the login page (or shown a "Sign in" link).
- **Checkout** at `/checkout`: labelled address fields (Address line 1, City, State, Postal code, Country, Phone), a "Total", and a "Place order" or "Pay" button. Afterwards a heading such as "Thank you" or "Order confirmed", plus the order number.
- **Vendor portal** at `/vendor`: a "Products" link and an "Add product" link or button. The form has labelled fields: Title, Description, Category (a `<select>` with the category names), Origin, Variant name, SKU, Price (in dollars), Stock. The save button is named "Create", "Save" or "Publish".
- **Admin** at `/admin`: a "Vendors" link. Vendors are listed in table rows (or list items or articles) that contain the store name and an "Approve" button. An optional confirmation dialog is supported.
