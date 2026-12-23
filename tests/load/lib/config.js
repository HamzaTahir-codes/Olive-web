// Shared configuration for all k6 scripts. Everything is overridable via env:
//   k6 run -e BASE_URL=https://staging.example.com tests/load/browse.js
//
// BASE_URL      - public entry point (NGINX / ALB). Web is served at "/", API at "/api/v1".
// API_URL       - override API base (default `${BASE_URL}/api/v1`).
// THINK_TIME_MULTIPLIER - scale user think time (0 = no sleeps, 1 = realistic).

function trimSlash(s) {
  return String(s).replace(/\/+$/, '');
}

export const BASE_URL = trimSlash(__ENV.BASE_URL || 'http://localhost');
export const API_URL = trimSlash(__ENV.API_URL || `${BASE_URL}/api/v1`);
// Health is mirrored under /api/v1/health so it is reachable through the LB
// (root /health/* would be routed to the web app by NGINX).
export const HEALTH_URL = __ENV.HEALTH_URL || `${API_URL}/health`;

export const THINK_TIME_MULTIPLIER = parseFloat(__ENV.THINK_TIME_MULTIPLIER || '1');

// Web routes (Next.js App Router). Override if the frontend uses different paths.
export const WEB_ROUTES = {
  home: __ENV.WEB_HOME_PATH || '/',
  category: __ENV.WEB_CATEGORY_PATH || '/categories/{slug}',
  search: __ENV.WEB_SEARCH_PATH || '/search?q={q}',
  product: __ENV.WEB_PRODUCT_PATH || '/products/{slug}',
  cart: __ENV.WEB_CART_PATH || '/cart',
};
// Set WEB_PAGES=false to load-test the API only (e.g. when web is on a CDN).
export const INCLUDE_WEB_PAGES = (__ENV.WEB_PAGES || 'true') !== 'false';

// Seeded accounts (docs/API_CONTRACT.md "Seed data").
export const ACCOUNTS = {
  customer: {
    email: __ENV.CUSTOMER_EMAIL || 'customer@olivia.test',
    password: __ENV.CUSTOMER_PASSWORD || 'Customer123!',
  },
  vendor: {
    email: __ENV.VENDOR_EMAIL || 'vendor@olivia.test',
    password: __ENV.VENDOR_PASSWORD || 'Vendor123!',
  },
  admin: {
    email: __ENV.ADMIN_EMAIL || 'admin@olivia.test',
    password: __ENV.ADMIN_PASSWORD || 'Admin123!',
  },
};

// Checkout user strategy:
//   auto     - VU 1 uses the seeded customer, other VUs register their own user once
//              (each authenticated user has exactly one cart, so VUs must not share a user)
//   seeded   - every VU logs in as the seeded customer (only safe with 1 VU)
//   register - every VU registers its own user
export const CHECKOUT_USER_MODE = __ENV.CHECKOUT_USER_MODE || 'auto';
export const LOADTEST_EMAIL_DOMAIN = __ENV.LOADTEST_EMAIL_DOMAIN || 'loadtest.olivia.test';
export const LOADTEST_PASSWORD = __ENV.LOADTEST_PASSWORD || 'LoadTest123!';

export const SEARCH_TERMS = (__ENV.SEARCH_TERMS ||
  'kalamata,olive oil,extra virgin,tapenade,castelvetrano,olive wood,soap,gift,green olives,arbequina,lemon,garlic,spread,picual,koroneiki')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const SORTS = ['relevance', 'price_asc', 'price_desc', 'newest', 'rating'];

export const SHIPPING_ADDRESS = {
  label: 'Load test',
  line1: '1 Olive Grove Way',
  line2: '',
  city: 'Austin',
  state: 'TX',
  postalCode: '78701',
  country: 'US',
  phone: '+15125550100',
};

// SLOs for the 10k concurrent-user target.
export const SLO_THRESHOLDS = {
  http_req_duration: ['p(95)<500', 'p(99)<1500'],
  http_req_failed: ['rate<0.01'],
  checks: ['rate>0.99'],
};

export const SUMMARY_TREND_STATS = ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'];

// Common options merged into every script.
export const BASE_OPTIONS = {
  discardResponseBodies: true, // bodies are opted into per-request (see lib/http.js) to save memory at 10k VUs
  summaryTrendStats: SUMMARY_TREND_STATS,
  userAgent: 'olivia-k6-loadtest/1.0',
  noConnectionReuse: false,
  insecureSkipTLSVerify: (__ENV.INSECURE_TLS || 'false') === 'true',
};

export function cloudOptions(name) {
  if (!__ENV.K6_CLOUD_PROJECT_ID) return {};
  return {
    cloud: {
      projectID: parseInt(__ENV.K6_CLOUD_PROJECT_ID, 10),
      name: `Olivia Market - ${name}`,
      // Distribute load across regions near the deployment for realistic latency.
      distribution: {
        primary: { loadZone: __ENV.K6_CLOUD_ZONE || 'amazon:us:ashburn', percent: 100 },
      },
    },
  };
}
