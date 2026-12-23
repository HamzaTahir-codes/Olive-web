'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Package } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { itemImage, packagesOf } from '@/components/orders/order-parts';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { OrderRowSkeleton } from '@/components/ui/skeleton';
import { SmartImage } from '@/components/ui/smart-image';
import { ordersApi } from '@/lib/api/endpoints';
import type { OrderStatus } from '@/lib/api/types';
import { formatDate, formatPrice, pluralize } from '@/lib/format';
import { orderStatus } from '@/lib/status';

export default function OrdersPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['orders', { page, status }],
    queryFn: () => ordersApi.list({ page, limit: 10, status: status || undefined }),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
  });
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-display-sm font-medium">Orders</h1>
        <Select
          label="Filter"
          containerClassName="w-48"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={[{ value: '', label: 'All orders' }, ...Object.entries(orderStatus).map(([v, e]) => ({ value: v, label: e.label }))]}
        />
      </div>
      <div className="mt-6 space-y-4" aria-busy={isFetching || undefined}>
        {isLoading ? (
          <>
            <OrderRowSkeleton />
            <OrderRowSkeleton />
          </>
        ) : isError ? (
          <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
            Couldn&apos;t load orders.
          </Alert>
        ) : !data?.data.length ? (
          <EmptyState
            icon={Package}
            title="No orders yet"
            description="When you place an order, you'll be able to track it here."
            action={
              <Button asChild>
                <Link href="/shop">Start shopping</Link>
              </Button>
            }
          />
        ) : (
          data.data.map((o) => {
            const pkgs = packagesOf(o);
            const items = pkgs.flatMap((p) => p.items);
            const delivered = pkgs.filter((p) => p.status === 'DELIVERED').length;
            return (
              <article key={o.id} className="rounded-lg border border-line bg-surface p-4 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-sans text-base font-semibold">
                    <Link href={`/account/orders/${o.id}`} className="hover:underline">
                      Order #{o.number}
                    </Link>
                  </h2>
                  <StatusBadge entry={orderStatus[o.status as OrderStatus]} />
                </div>
                <p className="mt-1 text-sm text-fg-muted">
                  Placed {formatDate(o.createdAt)} · <span className="tabular-nums">{formatPrice(o.totalCents)}</span>
                </p>
                <div className="mt-4 flex items-center gap-2">
                  {items.slice(0, 4).map((it) => (
                    <span key={it.id} className="relative size-14 overflow-hidden rounded-md bg-surface-sunken">
                      <SmartImage src={itemImage(it)} alt="" fill sizes="56px" className="object-cover" />
                    </span>
                  ))}
                  {items.length > 4 ? <span className="text-sm text-fg-muted">+{items.length - 4} more</span> : null}
                  {pkgs.length ? (
                    <span className="ml-auto text-sm text-fg-muted">
                      {pluralize(pkgs.length, 'package')} · {delivered} delivered
                    </span>
                  ) : null}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button asChild variant="secondary" size="sm">
                    <Link href={`/account/orders/${o.id}`}>View order</Link>
                  </Button>
                </div>
              </article>
            );
          })
        )}
      </div>
      {data && data.meta.totalPages > 1 ? <Pagination className="mt-6" page={data.meta.page} totalPages={data.meta.totalPages} onPageChange={setPage} /> : null}
    </div>
  );
}
