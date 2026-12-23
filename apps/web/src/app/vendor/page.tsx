'use client';

import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader, StatusTabs } from '@/components/dashboard/shell';
import { LazyRevenueChart } from '@/components/dashboard/lazy-chart';
import { ChartTable } from '@/components/dashboard/chart-table';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, StatCard } from '@/components/ui/card';
import { StatCardSkeleton, TableSkeleton } from '@/components/ui/skeleton';
import { SmartImage } from '@/components/ui/smart-image';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { vendorApi } from '@/lib/api/endpoints';
import { useAuth } from '@/lib/auth/hooks';
import { formatDate, formatNumber, formatPrice } from '@/lib/format';
import { vendorOrderStatus } from '@/lib/status';
import { firstName } from '@/lib/utils';
import { useVendorMe } from '@/lib/vendor';

type Range = '7d' | '30d' | '90d';

function delta(cur?: number, prev?: number) {
  if (cur === undefined || !prev) return undefined;
  return Math.round(((cur - prev) / prev) * 100);
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function VendorOverview() {
  const [range, setRange] = useState<Range>('30d');
  const { user } = useAuth();
  const { data: vendor } = useVendorMe();
  const a = useQuery({ queryKey: ['vendor', 'analytics', range], queryFn: () => vendorApi.analytics(range), placeholderData: (p) => p });
  const recent = useQuery({ queryKey: ['vendor', 'orders', { recent: true }], queryFn: () => vendorApi.orders({ limit: 5 }) });
  const toShip = useQuery({ queryKey: ['vendor', 'orders', 'count', 'PROCESSING'], queryFn: () => vendorApi.orders({ status: 'PROCESSING', limit: 1 }) });
  const newCount = useQuery({ queryKey: ['vendor', 'orders', 'count', 'PENDING'], queryFn: () => vendorApi.orders({ status: 'PENDING', limit: 1 }) });
  const d = a.data;
  const shipCount = d?.toShip ?? (toShip.data?.meta.total ?? 0) + (newCount.data?.meta.total ?? 0);

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${firstName(user?.name)}`}
        actions={
          <>
            <StatusTabs<Range>
              label="Date range"
              value={range}
              onChange={setRange}
              tabs={[
                { value: '7d', label: '7d' },
                { value: '30d', label: '30d' },
                { value: '90d', label: '90d' },
              ]}
            />
            {vendor ? (
              <Button asChild variant="secondary">
                <Link href={`/store/${vendor.slug}`}>
                  View store <ExternalLink className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            ) : null}
          </>
        }
      />
      {a.isError ? (
        <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => a.refetch()}>Try again</Button>}>
          Couldn&apos;t load analytics.
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {!d ? (
          [0, 1, 2, 3].map((i) => <StatCardSkeleton key={i} />)
        ) : (
          <>
            <StatCard label="Revenue" value={formatPrice(d.revenueCents)} delta={delta(d.revenueCents, d.previous?.revenueCents)} deltaLabel={`vs prev. ${range}`} />
            <StatCard label="Orders" value={formatNumber(d.orders)} delta={delta(d.orders, d.previous?.orders)} deltaLabel={`vs prev. ${range}`} />
            <StatCard label="Avg order" value={formatPrice(d.avgOrderCents)} delta={delta(d.avgOrderCents, d.previous?.avgOrderCents)} deltaLabel={`vs prev. ${range}`} />
            <StatCard label="To ship" value={formatNumber(shipCount)} href="/vendor/orders" tone={shipCount > 0 ? 'warning' : undefined} />
          </>
        )}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Revenue & orders" />
          {d ? (
            <>
              <LazyRevenueChart data={d.series ?? []} />
              <ChartTable data={d.series ?? []} />
            </>
          ) : (
            <div className="h-72" />
          )}
        </Card>
        <Card>
          <CardHeader title="Needs attention" />
          <ul className="space-y-3 text-sm">
            <li>
              <Link href="/vendor/orders" className="flex justify-between hover:underline">
                Orders to ship <span className="font-semibold tabular-nums">{shipCount}</span>
              </Link>
            </li>
            <li>
              <Link href="/vendor/inventory?filter=low" className="flex justify-between hover:underline">
                Low-stock SKUs <span className="font-semibold tabular-nums">{d?.lowStock ?? '—'}</span>
              </Link>
            </li>
            <li>
              <Link href="/vendor/reviews" className="flex justify-between hover:underline">
                New reviews <span className="font-semibold tabular-nums">{d?.newReviews ?? '—'}</span>
              </Link>
            </li>
          </ul>
          {vendor && vendor.status === 'APPROVED' && d && d.orders === 0 ? (
            <p className="mt-4 rounded-md bg-accent-subtle p-3 text-sm text-accent-subtle-fg">You&apos;re approved. Publish your products to start selling.</p>
          ) : null}
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="top-h" className="space-y-3">
          <h2 id="top-h" className="font-sans text-lg font-semibold">
            Top products
          </h2>
          {!d ? (
            <TableSkeleton rows={5} cols={3} />
          ) : (
            <Table caption="Top products">
              <THead>
                <tr>
                  <Th>Product</Th>
                  <Th numeric>Units</Th>
                  <Th numeric>Revenue</Th>
                </tr>
              </THead>
              <tbody>
                {d.topProducts.length ? (
                  d.topProducts.map((p, i) => (
                    <Tr key={p.id ?? p.productId ?? i}>
                      <Td>
                        <span className="flex items-center gap-3">
                          <span className="relative size-10 shrink-0 overflow-hidden rounded-md bg-surface-sunken">
                            <SmartImage src={p.imageUrl} alt="" fill sizes="40px" className="object-cover" />
                          </span>
                          <span className="line-clamp-1">{p.title}</span>
                        </span>
                      </Td>
                      <Td numeric>{formatNumber(p.units ?? p.quantity ?? 0)}</Td>
                      <Td numeric>{formatPrice(p.revenueCents)}</Td>
                    </Tr>
                  ))
                ) : (
                  <Tr>
                    <Td colSpan={3} className="text-center text-fg-muted">
                      No sales in this period yet.
                    </Td>
                  </Tr>
                )}
              </tbody>
            </Table>
          )}
        </section>
        <section aria-labelledby="recent-h" className="space-y-3">
          <h2 id="recent-h" className="font-sans text-lg font-semibold">
            Recent orders
          </h2>
          {recent.isLoading ? (
            <TableSkeleton rows={5} cols={3} />
          ) : (
            <Table caption="Recent orders">
              <THead>
                <tr>
                  <Th>Order</Th>
                  <Th>Status</Th>
                  <Th numeric>Payout</Th>
                </tr>
              </THead>
              <tbody>
                {recent.data?.data.length ? (
                  recent.data.data.map((o) => (
                    <Tr key={o.id}>
                      <Td>
                        <Link href={`/vendor/orders/${o.id}`} className="font-medium hover:underline">
                          #{o.order?.number ?? o.number ?? o.id.slice(-6)}
                        </Link>
                        <span className="block text-xs text-fg-muted">{formatDate(o.createdAt ?? o.order?.createdAt)}</span>
                      </Td>
                      <Td>
                        <StatusBadge entry={vendorOrderStatus[o.status]} />
                      </Td>
                      <Td numeric>{formatPrice(o.payoutCents ?? o.subtotalCents)}</Td>
                    </Tr>
                  ))
                ) : (
                  <Tr>
                    <Td colSpan={3} className="text-center text-fg-muted">
                      No orders yet.
                    </Td>
                  </Tr>
                )}
              </tbody>
            </Table>
          )}
        </section>
      </div>
    </>
  );
}
