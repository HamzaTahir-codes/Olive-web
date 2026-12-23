'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ShoppingCart } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader, StatusTabs } from '@/components/dashboard/shell';
import { Alert } from '@/components/ui/alert';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Table, TableEmpty, Td, Th, THead, Tr } from '@/components/ui/table';
import { vendorApi } from '@/lib/api/endpoints';
import type { VendorOrderStatus } from '@/lib/api/types';
import { formatDate, formatPrice } from '@/lib/format';
import { vendorOrderStatus } from '@/lib/status';
import { firstName } from '@/lib/utils';

type Tab = 'ALL' | VendorOrderStatus;

export default function VendorOrdersPage() {
  const [tab, setTab] = useState<Tab>('PENDING');
  const [page, setPage] = useState(1);
  const params = { status: tab === 'ALL' ? undefined : tab, page, limit: 25 };
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['vendor', 'orders', params],
    queryFn: () => vendorApi.orders(params),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
  });
  const rows = data?.data ?? [];
  return (
    <>
      <PageHeader title="Orders" description="Pack and ship new orders within 2 days." />
      <StatusTabs<Tab>
        label="Order status"
        value={tab}
        onChange={(t) => {
          setTab(t);
          setPage(1);
        }}
        tabs={[
          { value: 'PENDING', label: 'New' },
          { value: 'PROCESSING', label: 'Processing' },
          { value: 'SHIPPED', label: 'Shipped' },
          { value: 'DELIVERED', label: 'Delivered' },
          { value: 'CANCELLED', label: 'Cancelled' },
          { value: 'ALL', label: 'All' },
        ]}
      />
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
                <Th numeric>Items</Th>
                <Th numeric>Payout</Th>
                <Th>Status</Th>
              </tr>
            </THead>
            <tbody>
              {rows.length === 0 ? (
                <TableEmpty colSpan={6}>
                  {tab === 'PENDING' ? (
                    <EmptyState icon={ShoppingCart} title="No new orders" description="New orders will appear here. We'll also email you." action={<Button variant="secondary" onClick={() => setTab('ALL')}>View all orders</Button>} />
                  ) : (
                    <EmptyState title="Nothing to show" />
                  )}
                </TableEmpty>
              ) : (
                rows.map((o) => {
                  const created = o.order?.createdAt ?? o.createdAt;
                  const ageDays = created ? (Date.now() - new Date(created).getTime()) / 86400_000 : 0;
                  const addr = o.order?.shippingAddress ?? o.shippingAddress;
                  return (
                    <Tr key={o.id}>
                      <Td>
                        <Link href={`/vendor/orders/${o.id}`} prefetch={false} className="font-medium hover:underline">
                          #{o.order?.number ?? o.id.slice(-8)}
                        </Link>
                        {o.status === 'PENDING' && ageDays > 2 ? (
                          <Badge variant="danger" className="ml-2">
                            Ship now
                          </Badge>
                        ) : null}
                      </Td>
                      <Td className="whitespace-nowrap">{formatDate(created)}</Td>
                      <Td>
                        {firstName(o.order?.user?.name ?? addr?.name) || 'Customer'}
                        {addr?.city ? <span className="text-fg-muted"> · {addr.city}</span> : null}
                      </Td>
                      <Td numeric>{o.items.reduce((s, i) => s + i.quantity, 0)}</Td>
                      <Td numeric>{formatPrice(o.payoutCents ?? o.subtotalCents)}</Td>
                      <Td>
                        <StatusBadge entry={vendorOrderStatus[o.status]} />
                      </Td>
                    </Tr>
                  );
                })
              )}
            </tbody>
          </Table>
          {data ? <Pagination page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} limit={data.meta.limit} onPageChange={setPage} /> : null}
        </>
      )}
    </>
  );
}
