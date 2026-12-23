/**
 * DB-backed integration tests (real Postgres 16 + Redis 7). Run with `npm run test:integration`
 * (applies migrations + idempotent seed first). Requires DATABASE_URL / DIRECT_URL / REDIS_URL.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app';
import { loadConfig } from '../../src/config';

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp({ config: loadConfig({ ...process.env, LOG_LEVEL: 'silent', NODE_ENV: 'test' }), rateLimit: false, underPressure: false });
  await app.ready();
});
afterAll(async () => {
  await app?.close();
});

async function call(method: string, url: string, opts: { body?: unknown; token?: string; headers?: Record<string, string> } = {}) {
  const r = await app.inject({
    method: method as any,
    url,
    payload: opts.body as any,
    headers: { ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}), ...opts.headers },
  });
  return { status: r.statusCode, json: r.body ? r.json() : null, headers: r.headers };
}
const login = async (email: string, password: string) => (await call('POST', '/api/v1/auth/login', { body: { email, password } })).json.accessToken as string;

describe('integration: full purchase flow', () => {
  it('health ready', async () => {
    expect((await call('GET', '/health/ready')).status).toBe(200);
  });

  it('catalog search & filters', async () => {
    const all = await call('GET', '/api/v1/products?limit=100');
    expect(all.json.meta.total).toBeGreaterThanOrEqual(40);
    const q = await call('GET', '/api/v1/products?q=kalamta');
    expect(q.json.data.length).toBeGreaterThan(0);
    const f = await call('GET', '/api/v1/products?category=extra-virgin-olive-oil&sort=price_asc');
    const prices = f.json.data.map((p: any) => p.priceCents);
    expect(prices).toEqual([...prices].sort((a: number, b: number) => a - b));
  });

  it('register → guest cart → merge → checkout (mock) → confirm → vendor ships', async () => {
    const email = `it-${Date.now()}@olivia.test`;
    const reg = await call('POST', '/api/v1/auth/register', { body: { email, password: 'Integr8tion', name: 'IT' } });
    expect(reg.status).toBe(201);
    const token = reg.json.accessToken;

    const product = (await call('GET', '/api/v1/products/early-harvest-koroneiki-evoo')).json;
    const sid = randomUUID();
    const add = await call('POST', '/api/v1/cart/items', { headers: { 'x-cart-session': sid }, body: { variantId: product.variants[0].id, quantity: 1 } });
    expect(add.status).toBe(201);
    const merged = await call('POST', '/api/v1/cart/merge', { token, headers: { 'x-cart-session': sid } });
    expect(merged.json.itemCount).toBe(1);

    const order = await call('POST', '/api/v1/checkout', {
      token,
      body: { address: { line1: '1 Grove Rd', city: 'Austin', postalCode: '73301', country: 'US' } },
    });
    expect(order.status).toBe(201);
    expect(order.json.mockPayment).toBe(true);
    const paid = await call('POST', `/api/v1/checkout/mock-confirm/${order.json.orderId}`, { token });
    expect(paid.json.status).toBe('PAID');

    const vendorToken = await login('vendor@olivia.test', 'Vendor123!');
    const vos = await call('GET', '/api/v1/vendor/orders?limit=50', { token: vendorToken });
    const vo = vos.json.data.find((x: any) => x.order.id === order.json.orderId);
    expect(vo).toBeTruthy();
    const shipped = await call('PATCH', `/api/v1/vendor/orders/${vo.id}`, { token: vendorToken, body: { status: 'SHIPPED', carrier: 'UPS', trackingNumber: '1Z' } });
    expect(shipped.json.status).toBe('SHIPPED');
    const detail = await call('GET', `/api/v1/orders/${order.json.orderId}`, { token });
    expect(detail.json.status).toBe('SHIPPED');
  });

  it('admin can list vendors and stats', async () => {
    const t = await login('admin@olivia.test', 'Admin123!');
    expect((await call('GET', '/api/v1/admin/vendors', { token: t })).status).toBe(200);
    expect((await call('GET', '/api/v1/admin/stats', { token: t })).json.gmvCents).toBeGreaterThan(0);
  });
});
