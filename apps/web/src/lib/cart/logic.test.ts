import type { Cart } from '@/lib/api/types';
import { EMPTY_CART, applyAdd, applyRemove, applyUpdate, groupByVendor } from './logic';
import { useCartUi } from './ui-store';

const vendorA = { id: 'va', name: 'Kalamata Groves', slug: 'kalamata-groves' };
const vendorB = { id: 'vb', name: 'Lesvos Oils', slug: 'lesvos-oils' };
const product = (id: string, vendor = vendorA) => ({ id, title: `Product ${id}`, slug: `p-${id}`, imageUrl: null, vendor });

describe('cart optimistic logic', () => {
  it('adds a pending line to an empty cart and recalculates totals', () => {
    const next = applyAdd(undefined, { variant: { id: 'v1', name: '500g', priceCents: 1800, stock: 10 }, product: product('1'), quantity: 2 });
    expect(next.items).toHaveLength(1);
    expect(next.items[0]).toMatchObject({ pending: true, quantity: 2, lineTotalCents: 3600 });
    expect(next.subtotalCents).toBe(3600);
    expect(next.itemCount).toBe(2);
  });

  it('merges into an existing line and clamps to stock', () => {
    const c1 = applyAdd(EMPTY_CART, { variant: { id: 'v1', name: '500g', priceCents: 1000, stock: 3 }, product: product('1'), quantity: 2 });
    const c2 = applyAdd(c1, { variant: { id: 'v1', name: '500g', priceCents: 1000, stock: 3 }, product: product('1'), quantity: 5 });
    expect(c2.items).toHaveLength(1);
    expect(c2.items[0]!.quantity).toBe(3);
    expect(c2.subtotalCents).toBe(3000);
  });

  it('updates and removes lines immutably', () => {
    const base: Cart = applyAdd(EMPTY_CART, { variant: { id: 'v1', name: 'a', priceCents: 500, stock: 99 }, product: product('1'), quantity: 1 });
    const lineId = base.items[0]!.id;
    const updated = applyUpdate(base, lineId, 4);
    expect(updated.subtotalCents).toBe(2000);
    expect(base.subtotalCents).toBe(500);
    expect(applyUpdate(base, lineId, 0).items[0]!.quantity).toBe(1);
    const removed = applyRemove(updated, lineId);
    expect(removed).toEqual({ items: [], subtotalCents: 0, itemCount: 0 });
  });

  it('groups lines by vendor in first-seen order', () => {
    let c = applyAdd(EMPTY_CART, { variant: { id: 'v1', name: 'a', priceCents: 100, stock: 9 }, product: product('1', vendorB), quantity: 1 });
    c = applyAdd(c, { variant: { id: 'v2', name: 'b', priceCents: 100, stock: 9 }, product: product('2', vendorA), quantity: 1 });
    c = applyAdd(c, { variant: { id: 'v3', name: 'c', priceCents: 100, stock: 9 }, product: product('3', vendorB), quantity: 1 });
    const groups = groupByVendor(c.items);
    expect(groups.map((g) => g.vendor.name)).toEqual(['Lesvos Oils', 'Kalamata Groves']);
    expect(groups[0]!.items).toHaveLength(2);
  });
});

describe('cart UI store (zustand)', () => {
  it('opens/closes the drawer, bumps the badge and announces', () => {
    const s = useCartUi.getState();
    expect(s.drawerOpen).toBe(false);
    s.openDrawer();
    expect(useCartUi.getState().drawerOpen).toBe(true);
    s.closeDrawer();
    expect(useCartUi.getState().drawerOpen).toBe(false);
    const k = useCartUi.getState().bumpKey;
    s.bump();
    expect(useCartUi.getState().bumpKey).toBe(k + 1);
    s.announce('Added to cart');
    expect(useCartUi.getState().announcement).toBe('Added to cart');
  });
});
