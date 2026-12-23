'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/dashboard/shell';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Table, TableEmpty, Td, Th, THead, Tr } from '@/components/ui/table';
import { adminApi } from '@/lib/api/endpoints';
import type { Order } from '@/lib/api/types';
import { formatDate, formatPrice } from '@/lib/format';
import { orderStatus } from '@/lib/status';

export default function AdminOrdersPage() {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [status, debounced]);
  const params = { status: status || undefined, q: debounced || undefined, page, limit: 25 };
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'orders', params],
    queryFn: () => adminApi.orders(params),
    placeholderData: keepPreviousData,
  });
  const rows = (data?.data ?? []) as (Order & { _count?: { vendorOrders?: number; items?: number } })[];
  return (
    <>
      <PageHeader title="Orders" />
      <div className="flex flex-wrap items-end gap-3">
        <label className="block w-72">
          <span className="text-sm font-medium">Search</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Order # or customer email"
            className="mt-1.5 h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-base sm:text-sm"
          />
        </label>
        <Select
          label="Status"
          containerClassName="w-56"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[{ value: '', label: 'All statuses' }, ...Object.entries(orderStatus).map(([v, e]) => ({ value: v, label: e.label }))]}
        />
      </div>
      {isLoading ? (
        <TableSkeleton rows={8} cols={6} />
      ) : isError ? (
        <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
          Couldn&apos;t load orders.
        </Alert>
      ) : (
        <>
          <Table caption="Orders">
            <THead>
              <tr>
                <Th>Order</Th>
                <Th>Date</Th>
                <Th>Customer</Th>
                <Th numeric>Vendors</Th>
                <Th numeric>Total</Th>
                <Th>Status</Th>
              </tr>
            </THead>
            <tbody>
              {rows.length === 0 ? (
                <TableEmpty colSpan={6}>
                  <EmptyState title="Nothing to show" />
                </TableEmpty>
              ) : (
                rows.map((o) => (
                  <Tr key={o.id}>
                    <Td>
                      <Link href={`/admin/orders/${o.id}`} prefetch={false} className="font-medium hover:underline">
                        #{o.number}
                      </Link>
                    </Td>
                    <Td className="whitespace-nowrap">{formatDate(o.createdAt)}</Td>
                    <Td>
                      {o.user?.name}
                      <span className="block text-xs text-fg-muted">{o.user?.email}</span>
                    </Td>
                    <Td numeric>{o._count?.vendorOrders ?? o.vendorOrders?.length ?? '—'}</Td>
                    <Td numeric>{formatPrice(o.totalCents)}</Td>
                    <Td>
                      <StatusBadge entry={orderStatus[o.status]} />
                    </Td>
                  </Tr>
                ))
              )}
            </tbody>
          </Table>
          {data ? (
            <Pagination page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} limit={data.meta.limit} onPageChange={setPage} />
          ) : null}
        </>
      )}
    </>
  );
}
