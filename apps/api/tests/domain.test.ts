import { describe, expect, it, vi } from 'vitest';
import { Cache } from '../src/lib/cache';
import { deriveOrderStatus, canCustomerCancel } from '../src/modules/orders/service';
import { assertVendorTransition, fillSeries } from '../src/modules/vendor/service';
import { buildCategoryTree, buildProductSearchSql, ProductListQuery } from '../src/modules/catalog/service';
import { renderEmail } from '../src/modules/notifications/templates';
import { PresignBody } from '../src/modules/uploads/routes';
import { FakeRedis } from './helpers';

describe('Cache (cache-aside + namespace invalidation)', () => {
  it('serves hits from redis, single-flights concurrent misses and invalidates by namespace', async () => {
    const redis = new FakeRedis();
    const cache = new Cache(redis as any, 60);
    const loader = vi.fn(async () => ({ n: 1 }));
    const [a, b] = await Promise.all([cache.json(['products'], 'k', loader), cache.json(['products'], 'k', loader)]);
    expect(a).toBe('{"n":1}');
    expect(b).toBe(a);
    expect(loader).toHaveBeenCalledTimes(1);
    await cache.json(['products'], 'k', loader);
    expect(loader).toHaveBeenCalledTimes(1);
    await cache.invalidate('products');
    await cache.json(['products'], 'k', loader);
    expect(loader).toHaveBeenCalledTimes(2);
    // other namespaces untouched
    await cache.json(['vendors'], 'v', loader);
    await cache.invalidate('products');
    await cache.json(['vendors'], 'v', loader);
    expect(loader).toHaveBeenCalledTimes(3);
  });

  it('falls back to the loader when redis is down', async () => {
    const broken = { get: async () => { throw new Error('down'); } };
    const cache = new Cache(broken as any, 60);
    expect(await cache.json(['products'], 'k', async () => [1])).toBe('[1]');
  });
});

describe('order status derivation', () => {
  it('derives parent status from vendor sub-orders', () => {
    expect(deriveOrderStatus('PAID', ['PENDING', 'PROCESSING'])).toBe('PAID');
    expect(deriveOrderStatus('PAID', ['SHIPPED', 'PENDING'])).toBe('PARTIALLY_SHIPPED');
    expect(deriveOrderStatus('PARTIALLY_SHIPPED', ['SHIPPED', 'CANCELLED'])).toBe('SHIPPED');
    expect(deriveOrderStatus('SHIPPED', ['DELIVERED', 'DELIVERED'])).toBe('DELIVERED');
    expect(deriveOrderStatus('PAID', ['CANCELLED'])).toBe('CANCELLED');
    expect(deriveOrderStatus('PENDING_PAYMENT', ['SHIPPED'])).toBe('PENDING_PAYMENT');
  });
  it('allows customer cancel only before shipping', () => {
    expect(canCustomerCancel({ status: 'PAID', vendorOrders: [{ status: 'PROCESSING' }] })).toBe(true);
    expect(canCustomerCancel({ status: 'PAID', vendorOrders: [{ status: 'SHIPPED' }] })).toBe(false);
    expect(canCustomerCancel({ status: 'DELIVERED', vendorOrders: [] })).toBe(false);
  });
  it('validates vendor transitions', () => {
    expect(() => assertVendorTransition('PENDING', 'SHIPPED')).not.toThrow();
    expect(() => assertVendorTransition('SHIPPED', 'PENDING')).toThrow(/Cannot change status/);
    expect(() => assertVendorTransition('DELIVERED', 'CANCELLED')).toThrow();
  });
});

describe('catalog helpers', () => {
  it('builds a sorted category tree', () => {
    const tree = buildCategoryTree(
      [
        { id: 'b', name: 'B', slug: 'b', parentId: null, imageUrl: null, sortOrder: 2 },
        { id: 'a', name: 'A', slug: 'a', parentId: null, imageUrl: null, sortOrder: 1 },
        { id: 'a1', name: 'A1', slug: 'a1', parentId: 'a', imageUrl: null, sortOrder: 0 },
      ],
      new Map([['a1', 4]]),
    );
    expect(tree.map((c) => c.id)).toEqual(['a', 'b']);
    expect(tree[0].children[0]).toMatchObject({ id: 'a1', productCount: 4 });
  });

  it('builds parameterised search SQL (no injection via filters)', () => {
    const q = ProductListQuery.parse({ q: "olive'; DROP TABLE x;--", minPrice: '100', sort: 'price_asc', page: '2', limit: '10' });
    const sql = buildProductSearchSql(q);
    expect(sql.sql).not.toContain('DROP TABLE');
    expect(sql.values).toContain("olive'; DROP TABLE x;--");
    expect(sql.sql).toContain('websearch_to_tsquery');
    expect(sql.sql).toMatch(/ORDER BY mp\."price" ASC/);
    expect(sql.values).toContain(10); // limit
    expect(sql.values).toContain(10); // offset (page 2)
  });

  it('fills missing days in analytics series', () => {
    const s = fillSeries([{ date: '2026-01-02', revenueCents: 5, orders: 1 }], 3, new Date('2026-01-03T10:00:00Z'));
    expect(s).toEqual([
      { date: '2026-01-01', revenueCents: 0, orders: 0 },
      { date: '2026-01-02', revenueCents: 5, orders: 1 },
      { date: '2026-01-03', revenueCents: 0, orders: 0 },
    ]);
  });
});

describe('emails & uploads', () => {
  it('renders every template and escapes HTML', () => {
    const r = renderEmail('order-confirmation', {
      name: '<script>',
      orderNumber: 'OM-1',
      totalCents: 1234,
      items: [{ title: 'Oil', quantity: 2, priceCents: 500 }],
      url: 'http://x',
    });
    expect(r.subject).toContain('OM-1');
    expect(r.html).toContain('$12.34');
    expect(r.html).not.toContain('<script>');
    for (const t of ['welcome', 'verify-email', 'reset-password', 'vendor-new-order', 'vendor-approved', 'order-shipped'] as const)
      expect(renderEmail(t, { name: 'A', url: 'u', items: [] }).subject.length).toBeGreaterThan(3);
  });
  it('validates upload content type and size', () => {
    expect(PresignBody.safeParse({ contentType: 'image/png', kind: 'logo' }).success).toBe(true);
    expect(PresignBody.safeParse({ contentType: 'application/pdf', kind: 'logo' }).success).toBe(false);
    expect(PresignBody.safeParse({ contentType: 'image/png', kind: 'logo', contentLength: 3 * 1024 * 1024 }).success).toBe(false);
    expect(PresignBody.safeParse({ contentType: 'image/png', kind: 'product', contentLength: 3 * 1024 * 1024 }).success).toBe(true);
  });
});
