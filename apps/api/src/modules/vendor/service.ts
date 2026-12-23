import { Prisma, type PrismaClient, type VendorOrderStatus } from '@prisma/client';
import { AppError } from '../../lib/errors';

export const VENDOR_TRANSITIONS: Record<VendorOrderStatus, VendorOrderStatus[]> = {
  PENDING: ['PROCESSING', 'SHIPPED', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export function assertVendorTransition(from: VendorOrderStatus, to: VendorOrderStatus) {
  if (from === to) return;
  if (!VENDOR_TRANSITIONS[from].includes(to))
    throw new AppError(409, 'INVALID_STATUS_TRANSITION', `Cannot change status from ${from} to ${to}`, {
      allowed: VENDOR_TRANSITIONS[from],
    });
}

export const RANGE_DAYS = { '7d': 7, '30d': 30, '90d': 90 } as const;

const num = (v: unknown) => (typeof v === 'bigint' ? Number(v) : Number(v ?? 0));

export function fillSeries(rows: { date: string; revenueCents: number; orders: number }[], days: number, now = new Date()) {
  const map = new Map(rows.map((r) => [r.date, r]));
  const out: { date: string; revenueCents: number; orders: number }[] = [];
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(start.getTime() - i * 86400_000).toISOString().slice(0, 10);
    out.push(map.get(d) ?? { date: d, revenueCents: 0, orders: 0 });
  }
  return out;
}

const PAID_SQL = Prisma.sql`('PAID','PARTIALLY_SHIPPED','SHIPPED','DELIVERED')`;

export async function vendorAnalytics(db: PrismaClient, vendorId: string, days: number) {
  const since = new Date(Date.now() - days * 86400_000);
  const [series, top, totals] = await Promise.all([
    db.$queryRaw<{ date: string; revenue: bigint; orders: bigint }[]>`
      SELECT to_char(date_trunc('day', vo."createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS "date",
             SUM(vo."subtotalCents" - vo."discountCents") AS "revenue", COUNT(*) AS "orders"
      FROM "VendorOrder" vo JOIN "Order" o ON o."id" = vo."orderId"
      WHERE vo."vendorId" = ${vendorId} AND vo."createdAt" >= ${since}
        AND o."status"::text IN ${PAID_SQL} AND vo."status" <> 'CANCELLED'
      GROUP BY 1 ORDER BY 1`,
    db.$queryRaw<{ productId: string | null; title: string; units: bigint; revenue: bigint }[]>`
      SELECT oi."productId", MAX(oi."productTitle") AS "title", SUM(oi."quantity") AS "units",
             SUM(oi."quantity" * oi."priceCents") AS "revenue"
      FROM "OrderItem" oi
      JOIN "VendorOrder" vo ON vo."id" = oi."vendorOrderId"
      JOIN "Order" o ON o."id" = vo."orderId"
      WHERE vo."vendorId" = ${vendorId} AND vo."createdAt" >= ${since}
        AND o."status"::text IN ${PAID_SQL} AND vo."status" <> 'CANCELLED'
      GROUP BY oi."productId" ORDER BY "revenue" DESC LIMIT 5`,
    db.$queryRaw<{ revenue: bigint | null; orders: bigint; payout: bigint | null }[]>`
      SELECT SUM(vo."subtotalCents" - vo."discountCents") AS "revenue", COUNT(*) AS "orders", SUM(vo."payoutCents") AS "payout"
      FROM "VendorOrder" vo JOIN "Order" o ON o."id" = vo."orderId"
      WHERE vo."vendorId" = ${vendorId} AND vo."createdAt" >= ${since}
        AND o."status"::text IN ${PAID_SQL} AND vo."status" <> 'CANCELLED'`,
  ]);
  const revenueCents = num(totals[0]?.revenue);
  const orders = num(totals[0]?.orders);
  return {
    range: `${days}d`,
    revenueCents,
    orders,
    avgOrderCents: orders ? Math.round(revenueCents / orders) : 0,
    payoutCents: num(totals[0]?.payout),
    topProducts: top.map((t) => ({ productId: t.productId, title: t.title, units: num(t.units), revenueCents: num(t.revenue) })),
    series: fillSeries(
      series.map((s) => ({ date: s.date, revenueCents: num(s.revenue), orders: num(s.orders) })),
      days,
    ),
  };
}

export async function adminStats(db: PrismaClient, days = 30) {
  const since = new Date(Date.now() - days * 86400_000);
  const [gmv, series, users, vendors, products, pendingVendors, ordersByStatus] = await Promise.all([
    db.$queryRaw<{ gmv: bigint | null; orders: bigint; commission: bigint | null }[]>`
      SELECT SUM(o."totalCents") AS "gmv", COUNT(*) AS "orders",
             (SELECT SUM(vo."commissionCents") FROM "VendorOrder" vo JOIN "Order" o2 ON o2."id" = vo."orderId"
               WHERE o2."status"::text IN ${PAID_SQL} AND vo."status" <> 'CANCELLED') AS "commission"
      FROM "Order" o WHERE o."status"::text IN ${PAID_SQL}`,
    db.$queryRaw<{ date: string; revenue: bigint; orders: bigint }[]>`
      SELECT to_char(date_trunc('day', o."createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS "date",
             SUM(o."totalCents") AS "revenue", COUNT(*) AS "orders"
      FROM "Order" o WHERE o."createdAt" >= ${since} AND o."status"::text IN ${PAID_SQL}
      GROUP BY 1 ORDER BY 1`,
    db.user.count(),
    db.vendor.count({ where: { status: 'APPROVED' } }),
    db.product.count({ where: { status: 'ACTIVE' } }),
    db.vendor.count({ where: { status: 'PENDING' } }),
    db.order.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  const totalOrders = num(gmv[0]?.orders);
  const gmvCents = num(gmv[0]?.gmv);
  return {
    gmvCents,
    orders: totalOrders,
    avgOrderCents: totalOrders ? Math.round(gmvCents / totalOrders) : 0,
    commissionCents: num(gmv[0]?.commission),
    users,
    activeVendors: vendors,
    pendingVendors,
    activeProducts: products,
    ordersByStatus: Object.fromEntries(ordersByStatus.map((o) => [o.status, o._count._all])),
    series: fillSeries(
      series.map((s) => ({ date: s.date, revenueCents: num(s.revenue), orders: num(s.orders) })),
      days,
    ),
  };
}
