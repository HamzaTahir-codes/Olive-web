import type { OrderStatus, Prisma, PrismaClient, VendorOrderStatus } from '@prisma/client';
import type Stripe from 'stripe';
import type { JobQueues } from '../../lib/queues';
import type { Config } from '../../config';
import { AppError, conflict, notFound } from '../../lib/errors';
import { notify, notifyMany } from '../notifications/service';

export interface OrderDeps {
  prisma: PrismaClient;
  queues: JobQueues;
  stripe: Stripe | null;
  config: Config;
}

export const orderInclude = {
  items: { orderBy: { id: 'asc' } },
  vendorOrders: {
    include: {
      vendor: { select: { id: true, name: true, slug: true } },
      items: { orderBy: { id: 'asc' } },
    },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.OrderInclude;

export type OrderFull = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

const itemView = (i: OrderFull['items'][number]) => ({
  id: i.id,
  variantId: i.variantId,
  productId: i.productId,
  productTitle: i.productTitle,
  variantName: i.variantName,
  priceCents: i.priceCents,
  quantity: i.quantity,
  lineTotalCents: i.priceCents * i.quantity,
});

export function orderSummary(o: {
  id: string;
  number: string;
  status: OrderStatus;
  totalCents: number;
  subtotalCents: number;
  createdAt: Date;
  _count?: { items: number };
}) {
  return {
    id: o.id,
    number: o.number,
    status: o.status,
    subtotalCents: o.subtotalCents,
    totalCents: o.totalCents,
    itemCount: o._count?.items,
    createdAt: o.createdAt,
  };
}

export function orderView(o: OrderFull) {
  return {
    id: o.id,
    number: o.number,
    status: o.status,
    currency: o.currency,
    subtotalCents: o.subtotalCents,
    shippingCents: o.shippingCents,
    discountCents: o.discountCents,
    taxCents: o.taxCents,
    totalCents: o.totalCents,
    couponCode: o.couponCode,
    shippingAddress: o.shippingAddress,
    paymentIntentId: o.paymentIntentId,
    createdAt: o.createdAt,
    paidAt: o.paidAt,
    cancelledAt: o.cancelledAt,
    canCancel: canCustomerCancel(o),
    items: o.items.map(itemView),
    vendorOrders: o.vendorOrders.map((vo) => ({
      id: vo.id,
      vendor: vo.vendor,
      status: vo.status,
      subtotalCents: vo.subtotalCents,
      discountCents: vo.discountCents,
      shippingCents: vo.shippingCents,
      trackingNumber: vo.trackingNumber,
      carrier: vo.carrier,
      shippedAt: vo.shippedAt,
      deliveredAt: vo.deliveredAt,
      items: vo.items.map(itemView),
    })),
  };
}

const SHIPPED_STATES: VendorOrderStatus[] = ['SHIPPED', 'DELIVERED'];

export function canCustomerCancel(o: { status: OrderStatus; vendorOrders: { status: VendorOrderStatus }[] }) {
  return (
    (o.status === 'PENDING_PAYMENT' || o.status === 'PAID') &&
    !o.vendorOrders.some((vo) => SHIPPED_STATES.includes(vo.status))
  );
}

/** Derives the parent order status from its vendor sub-orders. */
export function deriveOrderStatus(current: OrderStatus, vendorStatuses: VendorOrderStatus[]): OrderStatus {
  if (current === 'PENDING_PAYMENT' || current === 'CANCELLED' || current === 'REFUNDED') return current;
  const live = vendorStatuses.filter((s) => s !== 'CANCELLED');
  if (live.length === 0) return 'CANCELLED';
  if (live.every((s) => s === 'DELIVERED')) return 'DELIVERED';
  if (live.every((s) => s === 'SHIPPED' || s === 'DELIVERED')) return 'SHIPPED';
  if (live.some((s) => s === 'SHIPPED' || s === 'DELIVERED')) return 'PARTIALLY_SHIPPED';
  return 'PAID';
}

export async function releaseStock(tx: Prisma.TransactionClient, items: { variantId: string | null; quantity: number }[]) {
  // Same deterministic lock order as checkout (by variant id) to avoid deadlocks.
  const ordered = [...items].sort((a, b) => ((a.variantId ?? '') < (b.variantId ?? '') ? -1 : (a.variantId ?? '') > (b.variantId ?? '') ? 1 : 0));
  for (const it of ordered) {
    if (!it.variantId) continue;
    await tx.productVariant.updateMany({ where: { id: it.variantId }, data: { stock: { increment: it.quantity } } });
  }
}

/** Idempotent: PENDING_PAYMENT → PAID, then fan out notifications/emails. Returns true if transitioned. */
export async function markOrderPaid(deps: OrderDeps, orderId: string): Promise<boolean> {
  const { prisma, queues, config } = deps;
  const res = await prisma.order.updateMany({
    where: { id: orderId, status: 'PENDING_PAYMENT' },
    data: { status: 'PAID', paidAt: new Date() },
  });
  if (res.count === 0) return false;
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      ...orderInclude,
      user: { select: { id: true, email: true, name: true } },
      vendorOrders: {
        include: {
          vendor: { select: { id: true, name: true, slug: true, owner: { select: { id: true, email: true, name: true } } } },
          items: true,
        },
      },
    },
  });
  if (!order) return true;
  await notify(prisma, order.userId, 'ORDER_PAID', `Order ${order.number} confirmed`, 'Thanks! Your payment was received.');
  await notifyMany(
    prisma,
    order.vendorOrders.map((vo) => ({
      userId: vo.vendor.owner.id,
      type: 'VENDOR_NEW_ORDER',
      title: `New order ${order.number}`,
      body: `${vo.items.reduce((s, i) => s + i.quantity, 0)} item(s) to fulfil.`,
    })),
  );
  await queues.email({
    template: 'order-confirmation',
    to: order.user.email,
    data: {
      name: order.user.name,
      orderNumber: order.number,
      totalCents: order.totalCents,
      items: order.items.map((i) => ({ title: `${i.productTitle} (${i.variantName})`, quantity: i.quantity, priceCents: i.priceCents })),
      url: `${config.WEB_URL}/account/orders/${order.id}`,
    },
  });
  for (const vo of order.vendorOrders) {
    await queues.email({
      template: 'vendor-new-order',
      to: vo.vendor.owner.email,
      data: {
        vendorName: vo.vendor.name,
        orderNumber: order.number,
        payoutCents: vo.payoutCents,
        items: vo.items.map((i) => ({ title: `${i.productTitle} (${i.variantName})`, quantity: i.quantity })),
        url: `${config.WEB_URL}/vendor/orders/${vo.id}`,
      },
    });
  }
  return true;
}

/**
 * Cancels an order (customer before shipping, payment failure, or expiry), releasing reserved stock and
 * coupon usage. Refunds through Stripe when the order had been paid.
 */
export async function cancelOrder(
  deps: OrderDeps,
  orderId: string,
  opts: { allowStatuses?: OrderStatus[]; reason?: string } = {},
) {
  const { prisma, stripe } = deps;
  const allow = opts.allowStatuses ?? ['PENDING_PAYMENT', 'PAID'];
  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true, vendorOrders: true } });
    if (!order) throw notFound('Order');
    if (!allow.includes(order.status) || order.vendorOrders.some((vo) => SHIPPED_STATES.includes(vo.status)))
      throw conflict('This order can no longer be cancelled', 'ORDER_NOT_CANCELLABLE');
    // Conditional transition guarantees stock is released exactly once even under concurrent cancels/webhooks.
    const upd = await tx.order.updateMany({
      where: { id: orderId, status: order.status },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    });
    if (upd.count === 0) throw conflict('Order status changed, please retry', 'ORDER_STATE_CHANGED');
    await tx.vendorOrder.updateMany({ where: { orderId }, data: { status: 'CANCELLED' } });
    await releaseStock(tx, order.items);
    if (order.couponId)
      await tx.coupon.updateMany({ where: { id: order.couponId, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
    return order;
  });

  if (result.status === 'PAID' && result.paymentIntentId && stripe) {
    await stripe.refunds.create({ payment_intent: result.paymentIntentId }, { idempotencyKey: `cancel-refund-${orderId}` });
  } else if (result.status === 'PENDING_PAYMENT' && result.paymentIntentId && stripe) {
    await stripe.paymentIntents.cancel(result.paymentIntentId).catch(() => undefined);
  }
  await notify(prisma, result.userId, 'ORDER_CANCELLED', `Order ${result.number} cancelled`, opts.reason ?? 'Your order was cancelled.');
  return result;
}

/** Admin refund: full refund; restocks only if nothing has shipped. */
export async function refundOrder(deps: OrderDeps, orderId: string) {
  const { prisma, stripe } = deps;
  const refundable: OrderStatus[] = ['PAID', 'PARTIALLY_SHIPPED', 'SHIPPED', 'DELIVERED'];
  const order = await prisma.$transaction(async (tx) => {
    const o = await tx.order.findUnique({ where: { id: orderId }, include: { items: true, vendorOrders: true } });
    if (!o) throw notFound('Order');
    if (!refundable.includes(o.status)) throw conflict(`Cannot refund an order in status ${o.status}`, 'ORDER_NOT_REFUNDABLE');
    const upd = await tx.order.updateMany({ where: { id: orderId, status: o.status }, data: { status: 'REFUNDED' } });
    if (upd.count === 0) throw conflict('Order status changed, please retry', 'ORDER_STATE_CHANGED');
    const anyShipped = o.vendorOrders.some((vo) => SHIPPED_STATES.includes(vo.status));
    await tx.vendorOrder.updateMany({
      where: { orderId, status: { in: ['PENDING', 'PROCESSING'] } },
      data: { status: 'CANCELLED' },
    });
    if (!anyShipped) await releaseStock(tx, o.items);
    return o;
  });
  let refundId: string | null = null;
  if (order.paymentIntentId && stripe) {
    const r = await stripe.refunds.create({ payment_intent: order.paymentIntentId }, { idempotencyKey: `refund-${orderId}` });
    refundId = r.id;
  } else {
    refundId = `re_mock_${orderId}`;
  }
  await notify(prisma, order.userId, 'ORDER_REFUNDED', `Order ${order.number} refunded`, 'A full refund has been issued.');
  return { orderId, status: 'REFUNDED' as const, refundId, amountCents: order.totalCents };
}

/** Cancels unpaid orders older than the configured TTL (called by the worker). */
export async function expireStaleOrders(deps: OrderDeps): Promise<number> {
  const cutoff = new Date(Date.now() - deps.config.PENDING_ORDER_TTL_MIN * 60_000);
  const stale = await deps.prisma.order.findMany({
    where: { status: 'PENDING_PAYMENT', createdAt: { lt: cutoff } },
    select: { id: true },
    take: 200,
  });
  let n = 0;
  for (const o of stale) {
    try {
      await cancelOrder(deps, o.id, { allowStatuses: ['PENDING_PAYMENT'], reason: 'Payment was not completed in time.' });
      n++;
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
    }
  }
  return n;
}
