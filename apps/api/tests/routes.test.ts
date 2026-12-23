import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { hashPassword } from '../src/lib/passwords';
import { FakeRedis, makeApp, prismaMock, testConfig, tokenFor } from './helpers';

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

const cartItem = (over: { stock?: number; quantity?: number; vendorId?: string } = {}) => ({
  id: 'ci1',
  cartId: 'cart1',
  variantId: 'var1',
  quantity: over.quantity ?? 2,
  createdAt: new Date(),
  variant: {
    id: 'var1',
    sku: 'SKU1',
    name: '500ml',
    priceCents: 1500,
    compareAtCents: null,
    stock: over.stock ?? 10,
    isActive: true,
    product: {
      id: 'p1',
      title: 'Early Harvest EVOO',
      slug: 'early-harvest-evoo',
      status: 'ACTIVE',
      vendorId: over.vendorId ?? 'v1',
      vendor: { id: over.vendorId ?? 'v1', name: 'Kalamata Groves', slug: 'kalamata-groves', status: 'APPROVED', commissionPct: null },
      images: [{ url: 'https://img/1.jpg', alt: 'x' }],
    },
  },
});

describe('health & errors', () => {
  it('GET /health/live', async () => {
    ({ app } = await makeApp());
    const r = await app.inject('/health/live');
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ status: 'ok' });
  });

  it('GET /health/ready checks DB + Redis and mirrors under /api/v1/health', async () => {
    const prisma = prismaMock();
    ({ app } = await makeApp({ prisma }));
    expect((await app.inject('/health/ready')).json()).toMatchObject({ status: 'ok', checks: { database: 'ok', redis: 'ok' } });
    prisma.$queryRaw.mockRejectedValueOnce(new Error('db down'));
    const r = await app.inject('/api/v1/health');
    expect(r.statusCode).toBe(503);
    expect(r.json().checks.database).toBe('fail');
  });

  it('unknown routes use the contract error format', async () => {
    ({ app } = await makeApp());
    const r = await app.inject('/api/v1/does-not-exist');
    expect(r.statusCode).toBe(404);
    expect(r.json()).toEqual({ error: { code: 'NOT_FOUND', message: expect.any(String) } });
  });

  it('validation errors → 400 VALIDATION_ERROR with details', async () => {
    ({ app } = await makeApp());
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { email: 'nope', password: 'x' } });
    expect(r.statusCode).toBe(400);
    expect(r.json().error.code).toBe('VALIDATION_ERROR');
    expect(r.json().error.details.map((d: any) => d.path)).toEqual(expect.arrayContaining(['email', 'password', 'name']));
  });

  it('invalid JSON → 400', async () => {
    ({ app } = await makeApp());
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/login', headers: { 'content-type': 'application/json' }, payload: '{bad' });
    expect(r.statusCode).toBe(400);
    expect(r.json().error.code).toBe('INVALID_JSON');
  });
});

describe('auth & RBAC', () => {
  it('register creates a user, sets the refresh cookie and queues emails', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockImplementation(async ({ data }: any) => ({ id: 'u1', role: 'CUSTOMER', emailVerified: false, avatarUrl: null, createdAt: new Date(), disabled: false, ...data }));
    prisma.verificationToken.create.mockResolvedValue({});
    prisma.refreshToken.create.mockImplementation(async ({ data }: any) => ({ id: 'rt1', ...data }));
    let queues;
    ({ app, queues } = await makeApp({ prisma }));
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { email: 'New@Olivia.test', password: 'Olive1234', name: 'New' } });
    expect(r.statusCode).toBe(201);
    const body = r.json();
    expect(body.user).toMatchObject({ id: 'u1', email: 'new@olivia.test', role: 'CUSTOMER' });
    expect(body.user.passwordHash).toBeUndefined();
    expect(typeof body.accessToken).toBe('string');
    const cookie = String(r.headers['set-cookie']);
    expect(cookie).toMatch(/refresh_token=/);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(queues!.email).toHaveBeenCalledWith(expect.objectContaining({ template: 'welcome' }));
    expect(queues!.email).toHaveBeenCalledWith(expect.objectContaining({ template: 'verify-email' }));
  });

  it('register with taken email → 409 EMAIL_TAKEN', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'x' });
    ({ app } = await makeApp({ prisma }));
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { email: 'a@b.co', password: 'Olive1234', name: 'A' } });
    expect(r.statusCode).toBe(409);
    expect(r.json().error.code).toBe('EMAIL_TAKEN');
  });

  it('login checks password and disabled flag', async () => {
    const prisma = prismaMock();
    const passwordHash = await hashPassword('Olive1234');
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', email: 'a@b.co', name: 'A', role: 'CUSTOMER', passwordHash, disabled: false, emailVerified: true, avatarUrl: null, createdAt: new Date(), vendor: null });
    prisma.refreshToken.create.mockImplementation(async ({ data }: any) => ({ id: 'rt1', ...data }));
    ({ app } = await makeApp({ prisma }));
    const bad = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'a@b.co', password: 'wrong' } });
    expect(bad.statusCode).toBe(401);
    expect(bad.json().error.code).toBe('INVALID_CREDENTIALS');
    const ok = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'a@b.co', password: 'Olive1234' } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().user.id).toBe('u1');
  });

  it('refresh without cookie → 401', async () => {
    ({ app } = await makeApp());
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/refresh' });
    expect(r.statusCode).toBe(401);
    expect(r.json().error.code).toBe('NO_REFRESH_TOKEN');
  });

  it('requireAuth / requireRole', async () => {
    let config;
    ({ app, config } = await makeApp());
    expect((await app.inject('/api/v1/me')).statusCode).toBe(401);
    expect((await app.inject({ url: '/api/v1/me', headers: { authorization: 'Bearer garbage' } })).json().error.code).toBe('INVALID_TOKEN');
    const customer = tokenFor(config!, 'CUSTOMER');
    const r = await app.inject({ url: '/api/v1/admin/stats', headers: { authorization: `Bearer ${customer}` } });
    expect(r.statusCode).toBe(403);
    expect((await app.inject({ url: '/api/v1/vendor/products', headers: { authorization: `Bearer ${customer}` } })).statusCode).toBe(403);
  });

  it('vendors only see their own products (404 for others)', async () => {
    const prisma = prismaMock();
    prisma.vendor.findUnique.mockResolvedValue({ id: 'v1', ownerId: 'user-vendor', status: 'APPROVED' });
    prisma.product.findFirst.mockResolvedValue(null);
    let config;
    ({ app, config } = await makeApp({ prisma }));
    const r = await app.inject({ url: '/api/v1/vendor/products/someone-elses', headers: { authorization: `Bearer ${tokenFor(config!, 'VENDOR')}` } });
    expect(r.statusCode).toBe(404);
    expect(prisma.product.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'someone-elses', vendorId: 'v1' } }));
  });

  it('admin vendor update writes an audit log and invalidates caches', async () => {
    const prisma = prismaMock();
    prisma.vendor.findUnique.mockResolvedValue({ id: 'v9', name: 'New', status: 'PENDING', commissionPct: null, owner: { id: 'o', email: 'o@x.co', name: 'O' } });
    prisma.vendor.update.mockResolvedValue({ id: 'v9', status: 'APPROVED', commissionPct: 12 });
    prisma.notification.create.mockResolvedValue({});
    prisma.auditLog.create.mockResolvedValue({});
    const redis = new FakeRedis();
    let config, queues;
    ({ app, config, queues } = await makeApp({ prisma, redis }));
    const r = await app.inject({
      method: 'PATCH',
      url: '/api/v1/admin/vendors/v9',
      headers: { authorization: `Bearer ${tokenFor(config!, 'ADMIN')}` },
      payload: { status: 'APPROVED', commissionPct: 12 },
    });
    expect(r.statusCode).toBe(200);
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'vendor.update', entity: 'Vendor', entityId: 'v9', actorId: 'user-admin' }),
    });
    expect(queues!.email).toHaveBeenCalledWith(expect.objectContaining({ template: 'vendor-approved' }));
    expect(redis.store.get('cv:vendors')).toBe('1');
  });
});

describe('catalog caching', () => {
  it('GET /categories is cached in redis with ETag / 304', async () => {
    const prisma = prismaMock();
    prisma.category.findMany.mockResolvedValue([{ id: 'c1', name: 'Table Olives', slug: 'table-olives', parentId: null, imageUrl: null, sortOrder: 0 }]);
    prisma.product.groupBy.mockResolvedValue([{ categoryId: 'c1', _count: { _all: 3 } }]);
    ({ app } = await makeApp({ prisma }));
    const r1 = await app.inject('/api/v1/categories');
    expect(r1.statusCode).toBe(200);
    expect(r1.json().data[0]).toMatchObject({ slug: 'table-olives', productCount: 3, children: [] });
    expect(r1.headers['cache-control']).toMatch(/public/);
    const etag = r1.headers.etag as string;
    const r2 = await app.inject({ url: '/api/v1/categories', headers: { 'if-none-match': etag } });
    expect(r2.statusCode).toBe(304);
    expect(prisma.category.findMany).toHaveBeenCalledTimes(1);
  });

  it('GET /products/:slug 404 for non-active products', async () => {
    const prisma = prismaMock();
    prisma.product.findUnique.mockResolvedValue(null);
    ({ app } = await makeApp({ prisma }));
    const r = await app.inject('/api/v1/products/missing');
    expect(r.statusCode).toBe(404);
  });

  it('GET /products validates query', async () => {
    ({ app } = await makeApp());
    const r = await app.inject('/api/v1/products?sort=bogus');
    expect(r.statusCode).toBe(400);
  });
});

describe('cart & checkout', () => {
  it('guest cart requires x-cart-session; add-to-cart beyond stock → 409 OUT_OF_STOCK', async () => {
    const prisma = prismaMock();
    prisma.cart.upsert.mockResolvedValue({ id: 'cart1' });
    prisma.cartItem.findUnique.mockResolvedValue(null);
    prisma.productVariant.findUnique.mockResolvedValue({ stock: 1, isActive: true, product: { status: 'ACTIVE', vendor: { status: 'APPROVED' } } });
    ({ app } = await makeApp({ prisma }));
    const noSession = await app.inject({ method: 'POST', url: '/api/v1/cart/items', payload: { variantId: 'var1', quantity: 1 } });
    expect(noSession.statusCode).toBe(400);
    expect(noSession.json().error.code).toBe('CART_SESSION_REQUIRED');
    const r = await app.inject({
      method: 'POST',
      url: '/api/v1/cart/items',
      headers: { 'x-cart-session': '6b1c4c2e-6a3f-4c45-9a0e-1f0f6d0e9b11' },
      payload: { variantId: 'var1', quantity: 2 },
    });
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toMatchObject({ code: 'OUT_OF_STOCK', details: { available: 1 } });
  });

  it('GET /cart returns contract shape for a guest', async () => {
    const prisma = prismaMock();
    prisma.cart.findUnique.mockResolvedValue({ id: 'cart1' });
    prisma.cartItem.findMany.mockResolvedValue([cartItem()]);
    ({ app } = await makeApp({ prisma }));
    const r = await app.inject({ url: '/api/v1/cart', headers: { 'x-cart-session': 'abcdefgh-1234' } });
    expect(r.json()).toMatchObject({
      subtotalCents: 3000,
      itemCount: 2,
      items: [{ id: 'ci1', quantity: 2, lineTotalCents: 3000, variant: { id: 'var1' }, product: { slug: 'early-harvest-evoo' } }],
    });
  });

  function checkoutPrisma(updateCount = 1) {
    const prisma = prismaMock();
    prisma.cart.findUnique.mockResolvedValue({ id: 'cart1', userId: 'user-customer' });
    prisma.cartItem.findMany.mockResolvedValue([cartItem({ quantity: 2 })]);
    prisma.address.findFirst.mockResolvedValue({ id: 'a1', userId: 'user-customer', line1: '1 St', city: 'X', postalCode: '1', country: 'US', isDefault: true, createdAt: new Date() });
    prisma.productVariant.updateMany.mockResolvedValue({ count: updateCount });
    prisma.order.create.mockImplementation(async ({ data }: any) => ({ id: 'o1', ...data }));
    prisma.vendorOrder.create.mockResolvedValue({});
    prisma.cartItem.deleteMany.mockResolvedValue({ count: 1 });
    return prisma;
  }

  it('POST /checkout/quote recomputes prices server-side', async () => {
    const prisma = checkoutPrisma();
    let config;
    ({ app, config } = await makeApp({ prisma }));
    const r = await app.inject({ method: 'POST', url: '/api/v1/checkout/quote', headers: { authorization: `Bearer ${tokenFor(config!, 'CUSTOMER')}` }, payload: {} });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ subtotalCents: 3000, shippingCents: 599, discountCents: 0, totalCents: 3599 });
    expect(r.json().vendorBreakdown[0]).toMatchObject({ vendorId: 'v1', commissionCents: 300, payoutCents: 3299 });
  });

  it('POST /checkout returns mockPayment:true without Stripe and decrements stock conditionally', async () => {
    const prisma = checkoutPrisma();
    let config;
    ({ app, config } = await makeApp({ prisma }));
    const r = await app.inject({ method: 'POST', url: '/api/v1/checkout', headers: { authorization: `Bearer ${tokenFor(config!, 'CUSTOMER')}` }, payload: { addressId: 'a1' } });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ orderId: 'o1', mockPayment: true, totalCents: 3599 });
    expect(r.json().orderNumber).toMatch(/^OM-\d{6}-[A-Z0-9]{6}$/);
    expect(prisma.productVariant.updateMany).toHaveBeenCalledWith({
      where: { id: 'var1', isActive: true, stock: { gte: 2 } },
      data: { stock: { decrement: 2 } },
    });
    expect(prisma.vendorOrder.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ vendorId: 'v1', commissionCents: 300, payoutCents: 3299 }),
    });
  });

  it('POST /checkout → 409 OUT_OF_STOCK when a concurrent buyer took the stock', async () => {
    const prisma = checkoutPrisma(0);
    let config;
    ({ app, config } = await makeApp({ prisma }));
    const r = await app.inject({ method: 'POST', url: '/api/v1/checkout', headers: { authorization: `Bearer ${tokenFor(config!, 'CUSTOMER')}` }, payload: { addressId: 'a1' } });
    expect(r.statusCode).toBe(409);
    expect(r.json().error.code).toBe('OUT_OF_STOCK');
    expect(prisma.order.create).not.toHaveBeenCalled();
  });

  it('POST /checkout requires an address', async () => {
    const prisma = checkoutPrisma();
    let config;
    ({ app, config } = await makeApp({ prisma }));
    const r = await app.inject({ method: 'POST', url: '/api/v1/checkout', headers: { authorization: `Bearer ${tokenFor(config!, 'CUSTOMER')}` }, payload: {} });
    expect(r.statusCode).toBe(400);
    expect(r.json().error.code).toBe('ADDRESS_REQUIRED');
  });

  it('mock-confirm is disabled when Stripe is configured', async () => {
    const config = testConfig({ STRIPE_SECRET_KEY: 'sk_test_123' });
    ({ app } = await makeApp({ config }));
    const r = await app.inject({ method: 'POST', url: '/api/v1/checkout/mock-confirm/o1', headers: { authorization: `Bearer ${tokenFor(config, 'CUSTOMER')}` } });
    expect(r.statusCode).toBe(404);
  });

  it('stripe webhook rejects when not configured', async () => {
    ({ app } = await makeApp());
    const r = await app.inject({ method: 'POST', url: '/api/v1/webhooks/stripe', headers: { 'content-type': 'application/json' }, payload: '{}' });
    expect(r.statusCode).toBe(400);
    expect(r.json().error.code).toBe('WEBHOOKS_DISABLED');
  });
});
