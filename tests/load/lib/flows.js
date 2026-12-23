// User journeys shared by all scenarios.
import { check, group } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import {
  ACCOUNTS,
  CHECKOUT_USER_MODE,
  INCLUDE_WEB_PAGES,
  LOADTEST_EMAIL_DOMAIN,
  LOADTEST_PASSWORD,
  SEARCH_TERMS,
  SHIPPING_ADDRESS,
  SORTS,
  WEB_ROUTES,
  HEALTH_URL,
} from './config.js';
import { api, fillPath, json, list, randomInt, randomItem, think, unwrap, uuidv4, webPage } from './http.js';
import { getProduct, listProducts, purchasableVariants, randomCategory } from './catalog.js';
import { isStale, login, registerOrLogin } from './auth.js';

export const cartAdds = new Counter('cart_adds');
export const ordersCreated = new Counter('orders_created');
export const outOfStock = new Counter('out_of_stock');
export const checkoutSuccess = new Rate('checkout_success');
export const checkoutDuration = new Trend('checkout_duration', true);

// ----------------------------------------------------------------------------
// Browse: home -> category listing -> search -> product detail -> add to cart (guest)
// ----------------------------------------------------------------------------
// Per-VU guest cart session (module scope is per VU in k6).
let guestCartSession = null;

export function browseFlow(data) {
  if (!guestCartSession || Math.random() < 0.2) guestCartSession = uuidv4(); // ~20% are "new" visitors

  group('home', () => {
    if (INCLUDE_WEB_PAGES) check(webPage(WEB_ROUTES.home, 'web /'), { 'home page 200': (r) => r.status === 200 });
    // Client-side fetches the home page performs
    check(api.get('/categories', { name: 'GET /categories', body: false }), { 'categories 200': (r) => r.status === 200 });
    listProducts({ sort: 'newest', limit: 12, page: 1 }, 'GET /products (home)');
  });
  think(1, 3);

  let candidates = [];
  group('category listing', () => {
    const cat = randomCategory(data);
    if (INCLUDE_WEB_PAGES) webPage(fillPath(WEB_ROUTES.category, { slug: cat.slug }), 'web /categories/:slug');
    candidates = listProducts({ category: cat.slug, sort: randomItem(SORTS), page: 1, limit: 24 }, 'GET /products?category');
    if (Math.random() < 0.3) {
      // paginate / filter like a real shopper
      listProducts({ category: cat.slug, page: 2, limit: 24, minPrice: 500, maxPrice: 5000 }, 'GET /products?category&page');
    }
  });
  think(2, 5);

  group('search', () => {
    const term = randomItem(SEARCH_TERMS);
    // typeahead: a couple of suggest calls as the user types
    const prefix = term.slice(0, Math.max(2, Math.ceil(term.length / 2)));
    check(api.get(`/search/suggest?q=${encodeURIComponent(prefix)}`, { name: 'GET /search/suggest', body: false }), {
      'suggest 200': (r) => r.status === 200,
    });
    check(api.get(`/search/suggest?q=${encodeURIComponent(term)}`, { name: 'GET /search/suggest', body: false }), {
      'suggest 200': (r) => r.status === 200,
    });
    if (INCLUDE_WEB_PAGES) webPage(fillPath(WEB_ROUTES.search, { q: term }), 'web /search');
    const results = listProducts({ q: term, sort: 'relevance', page: 1, limit: 24 }, 'GET /products?q');
    if (results.length) candidates = results;
  });
  think(2, 5);

  let product = null;
  group('product detail', () => {
    const fromList = candidates.length ? randomItem(candidates).slug : null;
    const slug = fromList || randomItem(data.slugs);
    if (INCLUDE_WEB_PAGES) webPage(fillPath(WEB_ROUTES.product, { slug }), 'web /products/:slug');
    product = getProduct(slug);
    check(api.get(`/products/${encodeURIComponent(slug)}/reviews?page=1`, { name: 'GET /products/:slug/reviews', body: false }), {
      'reviews 200': (r) => r.status === 200,
    });
  });
  think(3, 8);

  // ~35% of product views convert to add-to-cart
  if (Math.random() < 0.35) {
    group('add to cart (guest)', () => {
      let variants = purchasableVariants(product);
      let variantId = variants.length ? randomItem(variants).id : null;
      if (!variantId && data.variants.length) variantId = randomItem(data.variants).id;
      if (!variantId) return;
      const res = api.post(
        '/cart/items',
        { variantId, quantity: randomInt(1, 2) },
        { name: 'POST /cart/items', cartSession: guestCartSession, expectedStatuses: [200, 201, 409] },
      );
      if (res.status === 409) {
        outOfStock.add(1);
        return;
      }
      if (check(res, { 'add to cart 2xx': (r) => r.status === 200 || r.status === 201 })) cartAdds.add(1);
      think(1, 2);
      const cart = api.get('/cart', { name: 'GET /cart', cartSession: guestCartSession });
      check(cart, {
        'cart 200': (r) => r.status === 200,
        'cart has items': (r) => {
          const b = unwrap(json(r)) || {};
          return (b.itemCount || (b.items || []).length) > 0;
        },
      });
    });
    think(1, 3);
  }
}

// ----------------------------------------------------------------------------
// Checkout: login -> cart -> quote -> checkout -> mock-confirm -> order detail
// ----------------------------------------------------------------------------
let session = null;
let credentials = null;

function vuCredentials(data) {
  if (credentials) return credentials;
  const useSeeded = CHECKOUT_USER_MODE === 'seeded' || (CHECKOUT_USER_MODE === 'auto' && __VU === 1);
  if (useSeeded) {
    credentials = { email: ACCOUNTS.customer.email, password: ACCOUNTS.customer.password, register: false };
  } else {
    credentials = {
      email: `k6.${data.runId}.vu${__VU}@${LOADTEST_EMAIL_DOMAIN}`,
      password: LOADTEST_PASSWORD,
      register: true,
    };
  }
  return credentials;
}

function ensureSession(data) {
  if (!isStale(session)) return session;
  const c = vuCredentials(data);
  session = c.register ? registerOrLogin(c.email, c.password, `k6 VU ${__VU}`) : login(c.email, c.password);
  if (session && c.register) c.register = false; // registered once; log in on refresh
  return session;
}

function emptyCart(token) {
  const res = api.get('/cart', { name: 'GET /cart', token });
  const items = (unwrap(json(res)) || {}).items || [];
  items.forEach((it) => api.del(`/cart/items/${it.id}`, { name: 'DELETE /cart/items/:id', token, body: false }));
}

export function checkoutFlow(data) {
  const started = Date.now();
  let ok = false;

  group('checkout', () => {
    const s = ensureSession(data);
    if (!s) return;
    const token = s.token;
    check(api.get('/me', { name: 'GET /me', token, body: false }), { 'me 200': (r) => r.status === 200 });

    emptyCart(token); // leftovers from a failed iteration
    think(1, 2);

    // Add 1-3 distinct items
    const n = Math.min(randomInt(1, 3), data.variants.length);
    const picked = {};
    for (let i = 0; i < n * 3 && Object.keys(picked).length < n; i += 1) picked[randomItem(data.variants).id] = true;
    let added = 0;
    Object.keys(picked).forEach((variantId) => {
      const r = api.post('/cart/items', { variantId, quantity: 1 }, { name: 'POST /cart/items', token, expectedStatuses: [200, 201, 409] });
      if (r.status === 409) outOfStock.add(1);
      else if (check(r, { 'add to cart 2xx': (x) => x.status === 200 || x.status === 201 })) {
        added += 1;
        cartAdds.add(1);
      }
      think(0.5, 1.5);
    });
    if (added === 0) return;

    const cart = api.get('/cart', { name: 'GET /cart', token });
    check(cart, { 'cart subtotal > 0': (r) => ((unwrap(json(r)) || {}).subtotalCents || 0) > 0 });
    think(2, 4);

    const quote = api.post('/checkout/quote', { address: SHIPPING_ADDRESS }, { name: 'POST /checkout/quote', token });
    check(quote, {
      'quote 200': (r) => r.status === 200,
      'quote total > 0': (r) => ((unwrap(json(r)) || {}).totalCents || 0) > 0,
    });
    think(3, 6);

    const co = api.post('/checkout', { address: SHIPPING_ADDRESS }, { name: 'POST /checkout', token, expectedStatuses: [200, 201, 409] });
    if (co.status === 409) {
      outOfStock.add(1);
      return;
    }
    if (!check(co, { 'checkout 2xx': (r) => r.status === 200 || r.status === 201 })) return;
    const order = unwrap(json(co)) || {};
    if (!order.orderId) return;
    ordersCreated.add(1);

    if (order.mockPayment) {
      think(1, 2);
      const conf = api.post(`/checkout/mock-confirm/${order.orderId}`, undefined, {
        name: 'POST /checkout/mock-confirm/:orderId',
        token,
        body: false,
      });
      check(conf, { 'mock confirm 2xx': (r) => r.status >= 200 && r.status < 300 });
    }

    const detail = api.get(`/orders/${order.orderId}`, { name: 'GET /orders/:id', token });
    ok = check(detail, { 'order detail 200': (r) => r.status === 200 });
    if (order.mockPayment) {
      check(detail, {
        'order paid': (r) => {
          const st = (unwrap(json(r)) || {}).status;
          return st === 'PAID' || st === 'PENDING_PAYMENT'; // PENDING_PAYMENT allowed if confirmation is async
        },
      });
    }
    api.get('/orders?page=1', { name: 'GET /orders', token, body: false });
  });

  checkoutSuccess.add(ok);
  if (ok) checkoutDuration.add(Date.now() - started);
  think(5, 10);
}

// ----------------------------------------------------------------------------
// Smoke: one pass over every critical endpoint.
// ----------------------------------------------------------------------------
export function smokeFlow(data, opts) {
  const o = opts || {};
  group('health', () => {
    check(api.get(HEALTH_URL, { name: 'GET /health', body: false }), { 'health 200': (r) => r.status === 200 });
  });
  if (o.web) {
    group('web', () => {
      check(webPage(WEB_ROUTES.home, 'web /'), { 'home page 200': (r) => r.status === 200 });
      check(webPage(fillPath(WEB_ROUTES.product, { slug: data.slugs[0] }), 'web /products/:slug'), {
        'product page 200': (r) => r.status === 200,
      });
    });
  }
  group('catalog', () => {
    check(api.get('/categories', { name: 'GET /categories' }), {
      'categories 200': (r) => r.status === 200,
      'categories non-empty': (r) => list(json(r)).length > 0,
    });
    const products = listProducts({ page: 1, limit: 24 }, 'GET /products');
    check(products, { 'products non-empty': (p) => p.length > 0 });
    listProducts({ q: 'olive', page: 1, limit: 24 }, 'GET /products?q');
    const p = getProduct(randomItem(data.slugs));
    check(p, { 'product has variants': (x) => !!x && Array.isArray(x.variants) && x.variants.length > 0 });
    check(api.get('/search/suggest?q=ka', { name: 'GET /search/suggest', body: false }), { 'suggest 200': (r) => r.status === 200 });
    check(api.get('/vendors?page=1', { name: 'GET /vendors', body: false }), { 'vendors 200': (r) => r.status === 200 });
  });
  if (!o.readOnly) {
    group('guest cart', () => {
      const cs = uuidv4();
      if (!data.variants.length) return;
      const r = api.post('/cart/items', { variantId: randomItem(data.variants).id, quantity: 1 }, { name: 'POST /cart/items', cartSession: cs });
      check(r, { 'add to cart 2xx': (x) => x.status === 200 || x.status === 201 });
      check(api.get('/cart', { name: 'GET /cart', cartSession: cs }), {
        'cart has 1 item': (x) => ((unwrap(json(x)) || {}).items || []).length === 1,
      });
    });
    group('auth', () => {
      const s = login(ACCOUNTS.customer.email, ACCOUNTS.customer.password);
      if (s) check(api.get('/me', { name: 'GET /me', token: s.token }), { 'me 200': (r) => r.status === 200 });
    });
  }
  think(1, 2);
}
