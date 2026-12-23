'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { CheckCircle2, Store, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader, StatusTabs } from '@/components/dashboard/shell';
import { VendorActions } from '@/components/dashboard/vendor-actions';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { TableSkeleton } from '@/components/ui/skeleton';
import { SmartImage } from '@/components/ui/smart-image';
import { Table, TableEmpty, Td, Th, THead, Tr } from '@/components/ui/table';
import { adminApi } from '@/lib/api/endpoints';
import type { VendorStatus } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { countryName, vendorStatus } from '@/lib/status';

const TABS: { value: VendorStatus; label: string }[] = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'REJECTED', label: 'Rejected' },
];

export default function AdminVendorsPage() {
  const [status, setStatus] = useState<VendorStatus>('PENDING');
  const [page, setPage] = useState(1);
  const params = { status, page, limit: 25 };
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'vendors', params],
    queryFn: () => adminApi.vendors(params),
    placeholderData: keepPreviousData,
  });
  const pendingCount = useQuery({ queryKey: ['admin', 'vendors', 'count', 'PENDING'], queryFn: () => adminApi.vendors({ status: 'PENDING', limit: 1 }) });
  const rows = data?.data ?? [];
  return (
    <>
      <PageHeader title="Vendors" description="Review grower applications and manage stores." />
      <StatusTabs<VendorStatus>
        label="Vendor status"
        value={status}
        onChange={(s) => {
          setStatus(s);
          setPage(1);
        }}
        tabs={TABS.map((t) => (t.value === 'PENDING' ? { ...t, count: pendingCount.data?.meta.total } : t))}
      />
      {isLoading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : isError ? (
        <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
          Couldn&apos;t load vendors.
        </Alert>
      ) : (
        <>
          <Table caption="Vendors">
            <THead>
              <tr>
                <Th>Store</Th>
                <Th>Owner</Th>
                <Th>Country</Th>
                <Th>Applied</Th>
                <Th>Stripe</Th>
                <Th numeric>Products</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </tr>
            </THead>
            <tbody>
              {rows.length === 0 ? (
                <TableEmpty colSpan={8}>
                  {status === 'PENDING' ? (
                    <EmptyState icon={Store} title="No applications waiting" description="New grower applications will appear here." />
                  ) : (
                    <EmptyState title="Nothing to show" />
                  )}
                </TableEmpty>
              ) : (
                rows.map((v) => (
                  <Tr key={v.id}>
                    <Td>
                      <span className="flex items-center gap-3">
                        <span className="relative size-10 shrink-0 overflow-hidden rounded-pill bg-primary-subtle">
                          <SmartImage src={v.logoUrl} alt="" fill sizes="40px" className="object-cover" />
                        </span>
                        <span>
                          <Link href={`/admin/vendors/${v.id}`} prefetch={false} className="font-medium hover:underline">
                            {v.name}
                          </Link>
                          <span className="block text-xs text-fg-muted">/{v.slug}</span>
                        </span>
                      </span>
                    </Td>
                    <Td className="text-fg-muted">{v.owner?.email ?? v.supportEmail}</Td>
                    <Td>{countryName(v.country)}</Td>
                    <Td className="whitespace-nowrap">{formatDate(v.createdAt)}</Td>
                    <Td>
                      {v.payoutsEnabled ? (
                        <CheckCircle2 className="size-5 text-success-text" aria-label="Stripe connected" />
                      ) : (
                        <XCircle className="size-5 text-fg-subtle" aria-label="Stripe not connected" />
                      )}
                    </Td>
                    <Td numeric>{v.productCount ?? v._count?.products ?? 0}</Td>
                    <Td>
                      <StatusBadge entry={vendorStatus[v.status]} />
                    </Td>
                    <Td>
                      <VendorActions vendor={v} />
                    </Td>
                  </Tr>
                ))
              )}
            </tbody>
          </Table>
          {data ? <Pagination page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} limit={data.meta.limit} onPageChange={setPage} /> : null}
        </>
      )}
    </>
  );
}
