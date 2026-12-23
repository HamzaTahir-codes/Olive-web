import { AppError } from '../../lib/errors';

/** Pure pricing / commission / coupon logic (unit-tested; no I/O). All amounts in integer cents. */

export interface PricingLine {
  variantId: string;
  productId: string;
  vendorId: string;
  priceCents: number;
  quantity: number;
}

export interface PricingVendor {
  id: string;
  name: string;
  /** null => platform default */
  commissionPct: number | null;
}

export interface PricingCoupon {
  code: string;
  vendorId: string | null;
  type: 'PERCENT' | 'FIXED';
  /** PERCENT: 1-100; FIXED: cents */
  value: number;
  minSubtotalCents: number;
  maxUses?: number | null;
  usedCount?: number;
  startsAt?: Date | null;
  endsAt?: Date | null;
  isActive?: boolean;
}

export interface PricingSettings {
  shippingFlatCents: number;
  freeShippingThresholdCents: number;
  taxRatePct: number;
  platformCommissionPct: number;
}

export interface VendorBreakdown {
  vendorId: string;
  vendorName: string;
  itemCount: number;
  subtotalCents: number;
  discountCents: number;
  /** portion of discountCents funded by the vendor (vendor-scoped coupons) */
  vendorFundedDiscountCents: number;
  shippingCents: number;
  commissionPct: number;
  commissionCents: number;
  payoutCents: number;
}

export interface Quote {
  subtotalCents: number;
  shippingCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  currency: 'USD';
  couponCode: string | null;
  vendorBreakdown: VendorBreakdown[];
}

export function validateCoupon(c: PricingCoupon | null | undefined, now = new Date()): asserts c is PricingCoupon {
  if (!c || c.isActive === false) throw new AppError(400, 'COUPON_INVALID', 'This coupon code is not valid');
  if (c.startsAt && c.startsAt.getTime() > now.getTime())
    throw new AppError(400, 'COUPON_NOT_STARTED', 'This coupon is not active yet');
  if (c.endsAt && c.endsAt.getTime() < now.getTime()) throw new AppError(400, 'COUPON_EXPIRED', 'This coupon has expired');
  if (c.maxUses != null && (c.usedCount ?? 0) >= c.maxUses)
    throw new AppError(400, 'COUPON_USAGE_LIMIT', 'This coupon has reached its usage limit');
}

export function couponDiscount(c: Pick<PricingCoupon, 'type' | 'value'>, eligibleSubtotalCents: number): number {
  if (eligibleSubtotalCents <= 0) return 0;
  const raw =
    c.type === 'PERCENT'
      ? Math.floor((eligibleSubtotalCents * Math.min(Math.max(c.value, 0), 100)) / 100)
      : Math.max(c.value, 0);
  return Math.min(raw, eligibleSubtotalCents);
}

/** Splits `amount` across weights proportionally using largest-remainder so parts sum exactly to amount. */
export function allocate(amount: number, weights: number[]): number[] {
  const totalW = weights.reduce((s, w) => s + w, 0);
  if (amount <= 0 || totalW <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (amount * w) / totalW);
  const parts = exact.map(Math.floor);
  let rest = amount - parts.reduce((s, p) => s + p, 0);
  const order = exact.map((e, i) => ({ i, frac: e - Math.floor(e) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; rest > 0; k = (k + 1) % order.length, rest--) parts[order[k].i]++;
  return parts;
}

export function commissionFor(baseCents: number, pct: number): number {
  return Math.round((baseCents * pct) / 100);
}

export function computeQuote(
  lines: PricingLine[],
  vendors: Map<string, PricingVendor>,
  coupon: PricingCoupon | null,
  settings: PricingSettings,
  now = new Date(),
): Quote {
  if (lines.length === 0) throw new AppError(400, 'CART_EMPTY', 'Your cart is empty');

  const vendorIds: string[] = [];
  const vSubtotal = new Map<string, number>();
  const vItems = new Map<string, number>();
  for (const l of lines) {
    if (!vSubtotal.has(l.vendorId)) vendorIds.push(l.vendorId);
    vSubtotal.set(l.vendorId, (vSubtotal.get(l.vendorId) ?? 0) + l.priceCents * l.quantity);
    vItems.set(l.vendorId, (vItems.get(l.vendorId) ?? 0) + l.quantity);
  }
  const subtotalCents = [...vSubtotal.values()].reduce((s, v) => s + v, 0);

  const vDiscount = new Map<string, number>(vendorIds.map((id) => [id, 0]));
  const vVendorFunded = new Map<string, number>(vendorIds.map((id) => [id, 0]));

  if (coupon) {
    validateCoupon(coupon, now);
    if (coupon.vendorId) {
      const eligible = vSubtotal.get(coupon.vendorId) ?? 0;
      if (eligible === 0)
        throw new AppError(400, 'COUPON_NOT_APPLICABLE', 'This coupon does not apply to any item in your cart');
      if (eligible < coupon.minSubtotalCents)
        throw new AppError(400, 'COUPON_MIN_SUBTOTAL', `Spend at least ${coupon.minSubtotalCents} cents with this vendor to use this coupon`, {
          minSubtotalCents: coupon.minSubtotalCents,
        });
      const d = couponDiscount(coupon, eligible);
      vDiscount.set(coupon.vendorId, d);
      vVendorFunded.set(coupon.vendorId, d);
    } else {
      if (subtotalCents < coupon.minSubtotalCents)
        throw new AppError(400, 'COUPON_MIN_SUBTOTAL', `Spend at least ${coupon.minSubtotalCents} cents to use this coupon`, {
          minSubtotalCents: coupon.minSubtotalCents,
        });
      const d = couponDiscount(coupon, subtotalCents);
      const parts = allocate(d, vendorIds.map((id) => vSubtotal.get(id)!));
      vendorIds.forEach((id, i) => vDiscount.set(id, parts[i]));
    }
  }

  const vendorBreakdown: VendorBreakdown[] = vendorIds.map((id) => {
    const v = vendors.get(id);
    const sub = vSubtotal.get(id)!;
    const free = settings.freeShippingThresholdCents > 0 && sub >= settings.freeShippingThresholdCents;
    const shippingCents = free ? 0 : settings.shippingFlatCents;
    const commissionPct = v?.commissionPct ?? settings.platformCommissionPct;
    const vendorFunded = vVendorFunded.get(id)!;
    const base = sub - vendorFunded;
    const commissionCents = commissionFor(base, commissionPct);
    return {
      vendorId: id,
      vendorName: v?.name ?? '',
      itemCount: vItems.get(id)!,
      subtotalCents: sub,
      discountCents: vDiscount.get(id)!,
      vendorFundedDiscountCents: vendorFunded,
      shippingCents,
      commissionPct,
      commissionCents,
      payoutCents: base + shippingCents - commissionCents,
    };
  });

  const discountCents = vendorBreakdown.reduce((s, v) => s + v.discountCents, 0);
  const shippingCents = vendorBreakdown.reduce((s, v) => s + v.shippingCents, 0);
  const taxCents = Math.round(((subtotalCents - discountCents) * settings.taxRatePct) / 100);
  return {
    subtotalCents,
    shippingCents,
    discountCents,
    taxCents,
    totalCents: subtotalCents - discountCents + shippingCents + taxCents,
    currency: 'USD',
    couponCode: coupon?.code ?? null,
    vendorBreakdown,
  };
}
