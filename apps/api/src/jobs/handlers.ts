import type { PrismaClient } from '@prisma/client';
import type Stripe from 'stripe';
import type { Cache } from '../lib/cache';

/** Recomputes the denormalized product + vendor rating from visible reviews. */
export async function recalcRatings(prisma: PrismaClient, productId: string, cache?: Cache) {
  const agg = await prisma.review.aggregate({
    where: { productId, status: 'VISIBLE' },
    _avg: { rating: true },
    _count: { _all: true },
  });
  const product = await prisma.product.update({
    where: { id: productId },
    data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count._all },
    select: { vendorId: true },
  });
  const vendorAgg = await prisma.review.aggregate({
    where: { status: 'VISIBLE', product: { vendorId: product.vendorId } },
    _avg: { rating: true },
    _count: { _all: true },
  });
  await prisma.vendor.update({
    where: { id: product.vendorId },
    data: { ratingAvg: vendorAgg._avg.rating ?? 0, ratingCount: vendorAgg._count._all },
  });
  await cache?.invalidate('products', 'vendors', 'reviews');
}

export interface PayoutResult {
  vendorId: string;
  payoutId: string;
  amountCents: number;
  status: 'PAID' | 'FAILED';
}

/**
 * Weekly payouts: sums payoutCents of shipped/delivered vendor orders not yet paid out, creates a Payout row,
 * claims the vendor orders atomically (payoutId IS NULL guard), then transfers via Stripe Connect (or mock).
 */
export async function runPayouts(prisma: PrismaClient, stripe: Stripe | null, now = new Date()): Promise<PayoutResult[]> {
  const vendors = await prisma.vendor.findMany({
    where: { status: 'APPROVED', payoutsEnabled: true, stripeAccountId: { not: null } },
    select: { id: true, stripeAccountId: true },
  });
  const results: PayoutResult[] = [];
  for (const v of vendors) {
    const eligibleWhere = {
      vendorId: v.id,
      payoutId: null,
      status: { in: ['SHIPPED', 'DELIVERED'] as ('SHIPPED' | 'DELIVERED')[] },
      order: { status: { notIn: ['REFUNDED', 'CANCELLED'] as ('REFUNDED' | 'CANCELLED')[] } },
      createdAt: { lte: now },
    };
    const eligible = await prisma.vendorOrder.findMany({
      where: eligibleWhere,
      select: { id: true, payoutCents: true, createdAt: true },
    });
    if (eligible.length === 0) continue;
    const amountCents = eligible.reduce((s, e) => s + e.payoutCents, 0);
    if (amountCents <= 0) continue;
    const periodStart = eligible.reduce((m, e) => (e.createdAt < m ? e.createdAt : m), eligible[0].createdAt);

    const payout = await prisma.$transaction(async (tx) => {
      const p = await tx.payout.create({
        data: { vendorId: v.id, amountCents, status: 'PENDING', periodStart, periodEnd: now },
      });
      const claimed = await tx.vendorOrder.updateMany({
        where: { id: { in: eligible.map((e) => e.id) }, payoutId: null },
        data: { payoutId: p.id },
      });
      if (claimed.count !== eligible.length) throw new Error('vendor orders changed during payout; retry');
      return p;
    });

    try {
      let transferId: string;
      if (stripe && !v.stripeAccountId!.startsWith('acct_mock_')) {
        const t = await stripe.transfers.create(
          { amount: amountCents, currency: 'usd', destination: v.stripeAccountId!, metadata: { payoutId: payout.id, vendorId: v.id } },
          { idempotencyKey: `payout-${payout.id}` },
        );
        transferId = t.id;
      } else {
        transferId = `tr_mock_${payout.id}`;
      }
      await prisma.payout.update({ where: { id: payout.id }, data: { status: 'PAID', stripeTransferId: transferId } });
      results.push({ vendorId: v.id, payoutId: payout.id, amountCents, status: 'PAID' });
    } catch {
      // release the vendor orders so they are retried next run
      await prisma.$transaction([
        prisma.vendorOrder.updateMany({ where: { payoutId: payout.id }, data: { payoutId: null } }),
        prisma.payout.update({ where: { id: payout.id }, data: { status: 'FAILED' } }),
      ]);
      results.push({ vendorId: v.id, payoutId: payout.id, amountCents, status: 'FAILED' });
    }
  }
  return results;
}
