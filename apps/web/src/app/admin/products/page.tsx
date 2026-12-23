'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { PageHeader, StatusTabs } from '@/components/dashboard/shell';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { Textarea } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { RatingStars } from '@/components/ui/rating-stars';
import { TableSkeleton } from '@/components/ui/skeleton';
import { SmartImage } from '@/components/ui/smart-image';
import { Table, TableEmpty, Td, Th, THead, Tr } from '@/components/ui/table';
import { adminApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import type { AdminProduct, ProductStatus } from '@/lib/api/types';
import { formatDate, formatPriceRange } from '@/lib/format';
import { productStatus } from '@/lib/status';
import { toast } from '@/lib/toast';

export default function AdminProductsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<ProductStatus>('ACTIVE');
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [blocking, setBlocking] = useState<AdminProduct | null>(null);
  const [reason, setReason] = useState('');
  const [quick, setQuick] = useState<AdminProduct | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const params = { status, page, limit: 25, q: debounced || undefined };
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['admin', 'products', params], queryFn: () => adminApi.products(params), placeholderData: keepPreviousData });
  const m = useMutation({
    mutationFn: ({ p, status: s }: { p: AdminProduct; status: ProductStatus }) => adminApi.updateProduct(p.id, { status: s, reason: reason || undefined }),
    onSuccess: (_r, v) => {
      if (v.status === 'BLOCKED') toast.warning(`${v.p.title} blocked.`);
      else toast.success(`${v.p.title} restored.`);
      setBlocking(null);
      setReason('');
      void qc.invalidateQueries({ queryKey: ['admin', 'products'] });
    },
    onError: (e) => toast.error("Couldn't update product", { body: errorMessage(e) }),
  });
  const rows = data?.data ?? [];
  return (
    <>
      <PageHeader title="Product moderation" />
      <StatusTabs<ProductStatus>
        label="Product status"
        value={status}
        onChange={(s) => {
          setStatus(s);
          setPage(1);
        }}
        tabs={[
          { value: 'ACTIVE', label: 'Active' },
          { value: 'DRAFT', label: 'Draft' },
          { value: 'ARCHIVED', label: 'Archived' },
          { value: 'BLOCKED', label: 'Blocked' },
        ]}
      />
      <label className="block max-w-sm">
        <span className="sr-only">Search products</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products…" className="h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-base sm:text-sm" />
      </label>
      {isLoading ? (
        <TableSkeleton rows={8} cols={7} />
      ) : isError ? (
        <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
          Couldn&apos;t load products.
        </Alert>
      ) : (
        <>
          <Table caption="Products">
            <THead>
              <tr>
                <Th>Product</Th>
                <Th>Vendor</Th>
                <Th>Category</Th>
                <Th numeric>Price</Th>
                <Th>Rating</Th>
                <Th>Created</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </tr>
            </THead>
            <tbody>
              {rows.length === 0 ? (
                <TableEmpty colSpan={8}>
                  <EmptyState title="Nothing to show" />
                </TableEmpty>
              ) : (
                rows.map((p) => (
                  <Tr key={p.id}>
                    <Td>
                      <button type="button" onClick={() => setQuick(p)} className="flex items-center gap-3 text-left hover:underline">
                        <span className="relative size-10 shrink-0 overflow-hidden rounded-md bg-surface-sunken">
                          <SmartImage src={p.images?.[0]?.url} alt="" fill sizes="40px" className="object-cover" />
                        </span>
                        <span className="line-clamp-2 font-medium">{p.title}</span>
                      </button>
                    </Td>
                    <Td>{p.vendor?.name}</Td>
                    <Td>{p.category?.name}</Td>
                    <Td numeric>{formatPriceRange((p.variants ?? []).map((v) => v.priceCents))}</Td>
                    <Td>{p.ratingCount ? <RatingStars value={p.ratingAvg ?? 0} count={p.ratingCount} /> : '—'}</Td>
                    <Td className="whitespace-nowrap">{formatDate(p.createdAt)}</Td>
                    <Td>
                      <StatusBadge entry={productStatus[p.status]} />
                    </Td>
                    <Td>
                      {p.status === 'BLOCKED' ? (
                        <Button size="sm" variant="secondary" onClick={() => m.mutate({ p, status: 'ACTIVE' })}>
                          Unblock
                        </Button>
                      ) : (
                        <Button size="sm" variant="danger-ghost" onClick={() => setBlocking(p)}>
                          Block
                        </Button>
                      )}
                    </Td>
                  </Tr>
                ))
              )}
            </tbody>
          </Table>
          {data ? <Pagination page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} limit={data.meta.limit} onPageChange={setPage} /> : null}
        </>
      )}
      <Modal
        open={!!blocking}
        onOpenChange={(o) => !o && setBlocking(null)}
        title={`Block ${blocking?.title}?`}
        description="The product will be hidden from the storefront and the vendor can't republish it."
        footer={
          <>
            <Button variant="secondary" onClick={() => setBlocking(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={m.isPending} onClick={() => blocking && m.mutate({ p: blocking, status: 'BLOCKED' })}>
              Block product
            </Button>
          </>
        }
      >
        <Textarea label="Reason (shared with the vendor)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
      </Modal>
      <Drawer open={!!quick} onOpenChange={(o) => !o && setQuick(null)} title={quick?.title ?? 'Product'}>
        {quick ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {(quick.images ?? []).map((im) => (
                <span key={im.url} className="relative aspect-product overflow-hidden rounded-md bg-surface-sunken">
                  <SmartImage src={im.url} alt={im.alt ?? ''} fill sizes="200px" className="object-cover" />
                </span>
              ))}
            </div>
            <p className="whitespace-pre-line text-sm">{quick.description || 'No description.'}</p>
            <p className="text-sm text-fg-muted">
              {quick.vendor?.name} · {quick.category?.name}
            </p>
          </div>
        ) : null}
      </Drawer>
    </>
  );
}
