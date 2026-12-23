import type { Coupon, Prisma } from '@prisma/client';
import { z } from 'zod';
import type { Deps } from '../../lib/deps';
import { AppError, badRequest, notFound } from '../../lib/errors';
import { randomSuffix } from '../../lib/http';
import { withTxRetry } from '../../lib/tx-retry';
import { isPurchasable, loadCartItems, type CartItemFull } from '../cart/service';
import { AddressInput } from '../users/routes';
import { cancelOrder } from '../orders/service';
import { computeQuote, type PricingCoupon, type PricingSettings, type PricingVendor, type Quote } from './pricing';

export const CheckoutBody = z
  .object({
    addressId: z.string().min(1).max(64).optional(),
    address: AddressInput.omit({ isDefault: true, label: true }).optional(),
    couponCode: z
      .string()
      .trim()
      .max(40)
      .transform((s) => s.toUpperCase())
      .optional()
      .or(z.literal('').transform(() => undefined)),
  });
export type CheckoutBody = z.infer<typeof CheckoutBody>;

export function pricingSettings(c: Deps['config']): PricingSettings {
  return {
    shippingFlatCents: c.SHIPPING_FLAT_CENTS,
    freeShippingThresholdCents: c.FREE_SHIPPING_THRESHOLD_CENTS,
    taxRatePct: c.TAX_RATE_PCT,
    platformCommissionPct: c.PLATFORM_COMMISSION_PCT,
  };
}

export function toPricingCoupon(c: Coupon): PricingCoupon {
  return {
    code: c.code,
    vendorId: c.vendorId,
    type: c.type,
    value: c.value,
    minSubtotalCents: c.minSubtotalCents,
    maxUses: c.maxUses,
    usedCount: c.usedCount,
    startsAt: c.startsAt,
    endsAt: c.endsAt,
    isActive: c.isActive,
  };
}

export interface Prepared {
  items: CartItemFull[];
  quote: Quote;
  coupon: Coupon | null;
  cartId: string;
  address: Record<string, unknown> | null;
}

export async function prepareCheckout(
  deps: Pick<Deps, 'prisma' | 'config'>,
  userId: string,
  body: CheckoutBody,
  requireAddress: boolean,
): Promise<Prepared> {
  const { prisma, config } = deps;
  const cart = await prisma.cart.findUnique({ where: { userId } });
  const items = cart ? await loadCartItems(prisma, cart.id) : [];
  if (!cart || items.length === 0) throw badRequest('Your cart is empty', undefined, 'CART_EMPTY');

  const problems = items
    .filter((i) => !isPurchasable(i) || i.variant.stock < i.quantity)
    .map((i) => ({
      cartItemId: i.id,
      variantId: i.variantId,
      title: i.variant.product.title,
      requested: i.quantity,
      available: isPurchasable(i) ? i.variant.stock : 0,
    }));
  if (problems.length)
    throw new AppError(409, 'OUT_OF_STOCK', 'Some items in your cart are unavailable or low on stock', problems);

  let coupon: Coupon | null = null;
  if (body.couponCode) {
    coupon = await prisma.coupon.findUnique({ where: { code: body.couponCode } });
    if (!coupon) throw new AppError(400, 'COUPON_INVALID', 'This coupon code is not valid');
  }

  const vendors = new Map<string, PricingVendor>();
  for (const i of items) {
    const v = i.variant.product.vendor;
    vendors.set(v.id, { id: v.id, name: v.name, commissionPct: v.commissionPct == null ? null : Number(v.commissionPct) });
  }
  const quote = computeQuote(
    items.map((i) => ({
      variantId: i.variantId,
      productId: i.variant.product.id,
      vendorId: i.variant.product.vendorId,
      priceCents: i.variant.priceCents,
      quantity: i.quantity,
    })),
    vendors,
    coupon ? toPricingCoupon(coupon) : null,
    pricingSettings(config),
  );

  let address: Record<string, unknown> | null = null;
  if (body.addressId) {
    const a = await prisma.address.findFirst({ where: { id: body.addressId, userId } });
    if (!a) throw notFound('Address');
    const { id: _id, userId: _u, createdAt: _c, isDefault: _d, ...rest } = a;
    address = rest;
  } else if (body.address) {
    address = body.address;
  }
  if (requireAddress && !address) throw badRequest('A shipping address is required', undefined, 'ADDRESS_REQUIRED');
  return { items, quote, coupon, cartId: cart.id, address };
}

export function orderNumber(now = new Date()): string {
  const y = String(now.getUTCFullYear()).slice(2);
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `OM-${y}${m}${d}-${randomSuffix(6).toUpperCase()}`;
}

/**
 * Creates the order atomically: conditional stock decrement per line (`stock >= qty`) prevents overselling
 * under concurrency; coupon usage is reserved the same way; the order is split per vendor with commission.
 */
export async function placeOrder(deps: Deps, userId: string, p: Prepared) {
  const { prisma } = deps;
  // Lock stock rows in a deterministic order (by variant id) so two concurrent checkouts with
  // overlapping carts can never wait on each other's rows (Postgres deadlock 40P01).
  const lockOrder = [...p.items].sort((a, b) => (a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0));
  const order = await withTxRetry(() => prisma.$transaction(
    async (tx: Prisma.TransactionClient) => {
      for (const it of lockOrder) {
        const res = await tx.productVariant.updateMany({
          where: { id: it.variantId, isActive: true, stock: { gte: it.quantity } },
          data: { stock: { decrement: it.quantity } },
        });
        if (res.count === 0)
          throw new AppError(409, 'OUT_OF_STOCK', `"${it.variant.product.title}" just sold out or has insufficient stock`, {
            variantId: it.variantId,
          });
      }
      if (p.coupon) {
        const res = await tx.coupon.updateMany({
          where: {
            id: p.coupon.id,
            isActive: true,
            ...(p.coupon.maxUses != null ? { usedCount: { lt: p.coupon.maxUses } } : {}),
          },
          data: { usedCount: { increment: 1 } },
        });
        if (res.count === 0) throw new AppError(400, 'COUPON_USAGE_LIMIT', 'This coupon has reached its usage limit');
      }
      const q = p.quote;
      const created = await tx.order.create({
        data: {
          number: orderNumber(),
          userId,
          status: 'PENDING_PAYMENT',
          subtotalCents: q.subtotalCents,
          shippingCents: q.shippingCents,
          discountCents: q.discountCents,
          taxCents: q.taxCents,
          totalCents: q.totalCents,
          shippingAddress: p.address as Prisma.InputJsonValue,
          couponCode: p.coupon?.code ?? null,
          couponId: p.coupon?.id ?? null,
        },
      });
      for (const vb of q.vendorBreakdown) {
        await tx.vendorOrder.create({
          data: {
            orderId: created.id,
            vendorId: vb.vendorId,
            status: 'PENDING',
            subtotalCents: vb.subtotalCents,
            discountCents: vb.discountCents,
            shippingCents: vb.shippingCents,
            commissionCents: vb.commissionCents,
            payoutCents: vb.payoutCents,
            items: {
              create: p.items
                .filter((i) => i.variant.product.vendorId === vb.vendorId)
                .map((i) => ({
                  orderId: created.id,
                  variantId: i.variantId,
                  productId: i.variant.product.id,
                  productTitle: i.variant.product.title,
                  variantName: i.variant.name,
                  priceCents: i.variant.priceCents,
                  quantity: i.quantity,
                })),
            },
          },
        });
      }
      await tx.cartItem.deleteMany({ where: { cartId: p.cartId } });
      return created;
    },
    { timeout: 15_000, maxWait: 5_000 },
  ));

  if (!deps.stripe) {
    return { orderId: order.id, orderNumber: order.number, totalCents: order.totalCents, mockPayment: true as const };
  }
  try {
    const pi = await deps.stripe.paymentIntents.create(
      {
        amount: order.totalCents,
        currency: 'usd',
        automatic_payment_methods: { enabled: true },
        transfer_group: order.id,
        metadata: { orderId: order.id, orderNumber: order.number, userId },
      },
      { idempotencyKey: `pi-${order.id}` },
    );
    await prisma.order.update({ where: { id: order.id }, data: { paymentIntentId: pi.id } });
    return { orderId: order.id, orderNumber: order.number, totalCents: order.totalCents, clientSecret: pi.client_secret };
  } catch {
    await cancelOrder(deps, order.id, { allowStatuses: ['PENDING_PAYMENT'], reason: 'Payment could not be initialised.' }).catch(
      () => undefined,
    );
    throw new AppError(502, 'PAYMENT_PROVIDER_ERROR', 'Could not initialise payment, please try again');
  }
}
