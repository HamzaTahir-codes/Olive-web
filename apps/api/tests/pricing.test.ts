import { describe, expect, it } from 'vitest';
import {
  allocate,
  commissionFor,
  computeQuote,
  couponDiscount,
  validateCoupon,
  type PricingCoupon,
  type PricingLine,
  type PricingSettings,
  type PricingVendor,
} from '../src/modules/checkout/pricing';
import { AppError } from '../src/lib/errors';

const settings: PricingSettings = {
  shippingFlatCents: 599,
  freeShippingThresholdCents: 5000,
  taxRatePct: 8,
  platformCommissionPct: 10,
};
const vendors = new Map<string, PricingVendor>([
  ['vA', { id: 'vA', name: 'Kalamata Groves', commissionPct: null }],
  ['vB', { id: 'vB', name: 'Puglia Oro', commissionPct: 15 }],
]);
const line = (vendorId: string, priceCents: number, quantity: number, id = `${vendorId}-${priceCents}`): PricingLine => ({
  variantId: id,
  productId: `p-${id}`,
  vendorId,
  priceCents,
  quantity,
});
const coupon = (c: Partial<PricingCoupon>): PricingCoupon => ({
  code: 'C',
  vendorId: null,
  type: 'PERCENT',
  value: 10,
  minSubtotalCents: 0,
  isActive: true,
  ...c,
});
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as AppError).code;
  }
  return 'NO_ERROR';
};

describe('allocate', () => {
  it('splits exactly with largest remainder', () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(10, [3000, 1000])).toEqual([8, 2]);
    expect(allocate(0, [1, 2])).toEqual([0, 0]);
    const parts = allocate(997, [123, 456, 789]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(997);
  });
});

describe('couponDiscount', () => {
  it('percent floors and fixed caps at subtotal', () => {
    expect(couponDiscount({ type: 'PERCENT', value: 10 }, 1999)).toBe(199);
    expect(couponDiscount({ type: 'FIXED', value: 500 }, 300)).toBe(300);
    expect(couponDiscount({ type: 'PERCENT', value: 150 }, 1000)).toBe(1000);
    expect(couponDiscount({ type: 'FIXED', value: 500 }, 0)).toBe(0);
  });
});

describe('validateCoupon', () => {
  const now = new Date('2026-06-01T00:00:00Z');
  it('rejects inactive / not started / expired / exhausted', () => {
    expect(code(() => validateCoupon(null, now))).toBe('COUPON_INVALID');
    expect(code(() => validateCoupon(coupon({ isActive: false }), now))).toBe('COUPON_INVALID');
    expect(code(() => validateCoupon(coupon({ startsAt: new Date('2026-07-01') }), now))).toBe('COUPON_NOT_STARTED');
    expect(code(() => validateCoupon(coupon({ endsAt: new Date('2026-05-01') }), now))).toBe('COUPON_EXPIRED');
    expect(code(() => validateCoupon(coupon({ maxUses: 5, usedCount: 5 }), now))).toBe('COUPON_USAGE_LIMIT');
    expect(code(() => validateCoupon(coupon({ maxUses: 5, usedCount: 4 }), now))).toBe('NO_ERROR');
  });
});

describe('commissionFor', () => {
  it('rounds to nearest cent', () => {
    expect(commissionFor(1999, 10)).toBe(200);
    expect(commissionFor(1000, 12.5)).toBe(125);
  });
});

describe('computeQuote', () => {
  it('splits per vendor with shipping, tax and commission (no coupon)', () => {
    const q = computeQuote([line('vA', 1000, 2), line('vB', 2500, 2)], vendors, null, settings);
    expect(q.subtotalCents).toBe(7000);
    // vA 2000 < 5000 → flat shipping; vB 5000 ≥ 5000 → free
    expect(q.shippingCents).toBe(599);
    expect(q.discountCents).toBe(0);
    expect(q.taxCents).toBe(560); // 8% of 7000
    expect(q.totalCents).toBe(7000 + 599 + 560);
    const [a, b] = q.vendorBreakdown;
    expect(a).toMatchObject({ vendorId: 'vA', subtotalCents: 2000, shippingCents: 599, commissionPct: 10, commissionCents: 200, payoutCents: 2399 });
    expect(b).toMatchObject({ vendorId: 'vB', subtotalCents: 5000, shippingCents: 0, commissionPct: 15, commissionCents: 750, payoutCents: 4250 });
  });

  it('platform coupon is allocated across vendors and funded by the platform', () => {
    const q = computeQuote([line('vA', 1000, 3), line('vB', 1000, 1)], vendors, coupon({ value: 10 }), settings);
    expect(q.discountCents).toBe(400);
    expect(q.vendorBreakdown.map((v) => v.discountCents)).toEqual([300, 100]);
    // commission & payout unaffected by platform-funded discount
    expect(q.vendorBreakdown[0].commissionCents).toBe(300);
    expect(q.vendorBreakdown[0].vendorFundedDiscountCents).toBe(0);
    expect(q.totalCents).toBe(q.subtotalCents - 400 + q.shippingCents + q.taxCents);
  });

  it('vendor coupon applies only to that vendor and reduces its commission base', () => {
    const q = computeQuote(
      [line('vA', 2000, 2), line('vB', 1000, 1)],
      vendors,
      coupon({ vendorId: 'vA', type: 'FIXED', value: 500, minSubtotalCents: 3000 }),
      settings,
    );
    expect(q.discountCents).toBe(500);
    const a = q.vendorBreakdown.find((v) => v.vendorId === 'vA')!;
    const b = q.vendorBreakdown.find((v) => v.vendorId === 'vB')!;
    expect(a.discountCents).toBe(500);
    expect(a.vendorFundedDiscountCents).toBe(500);
    expect(a.commissionCents).toBe(350); // 10% of 3500
    expect(a.payoutCents).toBe(3500 + 599 - 350);
    expect(b.discountCents).toBe(0);
  });

  it('enforces coupon applicability and minimums', () => {
    expect(code(() => computeQuote([line('vB', 1000, 1)], vendors, coupon({ vendorId: 'vA' }), settings))).toBe('COUPON_NOT_APPLICABLE');
    expect(code(() => computeQuote([line('vA', 1000, 1)], vendors, coupon({ minSubtotalCents: 2000 }), settings))).toBe('COUPON_MIN_SUBTOTAL');
    expect(code(() => computeQuote([line('vA', 1000, 1)], vendors, coupon({ vendorId: 'vA', minSubtotalCents: 2000 }), settings))).toBe(
      'COUPON_MIN_SUBTOTAL',
    );
  });

  it('rejects empty carts', () => {
    expect(code(() => computeQuote([], vendors, null, settings))).toBe('CART_EMPTY');
  });

  it('threshold 0 disables free shipping; tax 0 gives no tax', () => {
    const q = computeQuote([line('vA', 100000, 1)], vendors, null, { ...settings, freeShippingThresholdCents: 0, taxRatePct: 0 });
    expect(q.shippingCents).toBe(599);
    expect(q.taxCents).toBe(0);
  });
});
