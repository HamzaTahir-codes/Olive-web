'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { LazyRevenueChart } from '@/components/dashboard/lazy-chart';
import { ChartTable } from '@/components/dashboard/chart-table';
import { PageHeader, StatusTabs } from '@/components/dashboard/shell';
import { VendorActions } from '@/components/dashboard/vendor-actions';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, StatCard } from '@/components/ui/card';
import { Stars } from '@/components/ui/rating-stars';
import { StatCardSkeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/api/endpoints';
import { formatDate, formatNumber, formatPrice } from '@/lib/format';
import { orderStatus } from '@/lib/status';

const num = (v: unknown) => (typeof v === 'number' ? v : 0);

export default function AdminOverview() {
  const [days, setDays] = useState<'7' | '30' | '90'>('30');
  const stats = useQuery({ queryKey: ['admin', 'stats', days], queryFn: () => adminApi.stats(Number(days)), placeholderData: (p) => p });
  const pending = useQuery({ queryKey: ['admin', 'vendors', { status: 'PENDING', limit: 5 }], queryFn: () => adminApi.vendors({ status: 'PENDING', limit: 5 }) });
  const reviews = useQuery({ queryKey: ['admin', 'reviews', 'recent'], queryFn: () => adminApi.reviews({ status: 'VISIBLE', limit: 50 }) });
  const orders = useQuery({ queryKey: ['admin', 'orders', 'recent'], queryFn: () => adminApi.orders({ limit: 50 }) });
  const s = stats.data;
  const series = (s?.series ?? []).map((p) => ({ date: p.date, revenueCents: p.revenueCents ?? p.gmvCents ?? 0, orders: p.orders }));
  const flagged = (reviews.data?.data ?? []).filter((r) => r.rating <= 2).slice(0, 5);
  const large = [...(orders.data?.data ?? [])].sort((a, b) => b.totalCents - a.totalCents).slice(0, 5);

  return (
    <>
      <PageHeader
        title="Platform overview"
        actions={
          <StatusTabs<'7' | '30' | '90'>
            label="Date range"
            value={days}
            onChange={setDays}
            tabs={[
              { value: '7', label: '7d' },
              { value: '30', label: '30d' },
              { value: '90', label: '90d' },
            ]}
          />
        }
      />
      {stats.isError ? (
        <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => stats.refetch()}>Try again</Button>}>
          Couldn&apos;t load platform stats.
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {!s ? (
          [0, 1, 2, 3, 4, 5].map((i) => <StatCardSkeleton key={i} />)
        ) : (
          <>
            <StatCard label="GMV" value={formatPrice(num(s.gmvCents))} />
            <StatCard label="Orders" value={formatNumber(num(s.orders))} />
            <StatCard label="Platform commission" value={formatPrice(num(s.commissionCents))} />
            <StatCard label="Active vendors" value={formatNumber(num(s.activeVendors))} />
            <StatCard label="Customers" value={formatNumber(num(s.newCustomers ?? s.users ?? s.customers))} />
            <StatCard label="Pending approvals" value={formatNumber(num(s.pendingVendors))} href="/admin/vendors" tone={num(s.pendingVendors) > 0 ? 'warning' : undefined} />
          </>
        )}
      </div>
      <Card>
        <CardHeader title="GMV & orders" />
        {s ? (
          <>
            <LazyRevenueChart data={series} revenueLabel="GMV" />
            <ChartTable data={series} revenueLabel="GMV" />
          </>
        ) : (
          <div className="h-72" />
        )}
      </Card>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Vendor approvals waiting" action={<Link href="/admin/vendors" className="text-sm text-link underline">All</Link>} />
          {pending.data?.data.length ? (
            <ul className="divide-y divide-line">
              {pending.data.data.map((v) => (
                <li key={v.id} className="space-y-2 py-3">
                  <Link href={`/admin/vendors/${v.id}`} className="font-medium hover:underline">
                    {v.name}
                  </Link>
                  <p className="text-xs text-fg-muted">Applied {formatDate(v.createdAt)}</p>
                  <VendorActions vendor={v} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-muted">No applications waiting.</p>
          )}
        </Card>
        <Card>
          <CardHeader title="Flagged reviews" action={<Link href="/admin/reviews" className="text-sm text-link underline">All</Link>} />
          {flagged.length ? (
            <ul className="divide-y divide-line">
              {flagged.map((r) => (
                <li key={r.id} className="py-3 text-sm">
                  <Stars value={r.rating} />
                  <p className="line-clamp-2">{r.title ?? r.body}</p>
                  <p className="text-xs text-fg-muted">{r.product?.title}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-muted">No low-rated reviews.</p>
          )}
        </Card>
        <Card>
          <CardHeader title="Recent large orders" action={<Link href="/admin/orders" className="text-sm text-link underline">All</Link>} />
          {large.length ? (
            <ul className="divide-y divide-line">
              {large.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2 py-3 text-sm">
                  <Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">
                    #{o.number}
                  </Link>
                  <StatusBadge entry={orderStatus[o.status]} />
                  <span className="tabular-nums">{formatPrice(o.totalCents)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-muted">No orders yet.</p>
          )}
        </Card>
      </div>
    </>
  );
}
