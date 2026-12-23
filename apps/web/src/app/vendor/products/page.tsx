'use client';

import * as DM from '@radix-ui/react-dropdown-menu';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MoreHorizontal, Package, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PageHeader, StatusTabs } from '@/components/dashboard/shell';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { TableSkeleton } from '@/components/ui/skeleton';
import { SmartImage } from '@/components/ui/smart-image';
import { Table, TableEmpty, Td, Th, THead, Tr } from '@/components/ui/table';
import { vendorApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import type { ProductStatus, VendorProduct } from '@/lib/api/types';
import { formatNumber, formatPriceRange, formatRelative } from '@/lib/format';
import { productStatus } from '@/lib/status';
import { toast } from '@/lib/toast';

type Tab = 'ALL' | ProductStatus;

const menuItem = 'flex h-10 cursor-pointer items-center rounded-md px-3 text-sm outline-none data-[highlighted]:bg-primary-subtle data-[highlighted]:text-primary-subtle-fg';

export default function VendorProductsPage() {
  const qc = useQueryClient();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('ALL');
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<{ p: VendorProduct; action: 'archive' | 'delete' } | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [tab, debounced]);

  const params = { page, limit: 25, status: tab === 'ALL' ? undefined : tab, q: debounced || undefined };
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['vendor', 'products', params],
    queryFn: () => vendorApi.products(params),
    placeholderData: keepPreviousData,
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: ['vendor', 'products'] });
  const setStatus = useMutation({
    mutationFn: ({ ids, status }: { ids: string[]; status: ProductStatus }) => Promise.all(ids.map((id) => vendorApi.updateProduct(id, { status }))),
    onSuccess: (_r, v) => {
      toast.success(v.status === 'ACTIVE' ? `${v.ids.length} product(s) published` : `${v.ids.length} product(s) archived`);
      setSelected([]);
      setConfirm(null);
      void invalidate();
    },
    onError: (e) => toast.error("Couldn't save changes", { body: errorMessage(e) }),
  });
  const del = useMutation({
    mutationFn: (id: string) => vendorApi.deleteProduct(id),
    onSuccess: () => {
      toast.info('Product deleted.');
      setConfirm(null);
      void invalidate();
    },
    onError: (e) => toast.error("Couldn't delete product", { body: errorMessage(e) }),
  });

  const rows = data?.data ?? [];
  const allChecked = rows.length > 0 && rows.every((r) => selected.includes(r.id));

  return (
    <>
      <PageHeader
        title={`Products${data ? ` (${formatNumber(data.meta.total)})` : ''}`}
        actions={
          <Button asChild>
            <Link href="/vendor/products/new">
              <Plus className="size-4" aria-hidden="true" /> Add product
            </Link>
          </Button>
        }
      />
      <StatusTabs<Tab>
        label="Product status"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'ALL', label: 'All' },
          { value: 'ACTIVE', label: 'Active' },
          { value: 'DRAFT', label: 'Draft' },
          { value: 'ARCHIVED', label: 'Archived' },
          { value: 'BLOCKED', label: 'Blocked' },
        ]}
      />
      {selected.length ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-primary-subtle px-4 py-2 text-sm text-primary-subtle-fg">
          <span className="font-medium">{selected.length} selected</span>
          <Button size="sm" variant="secondary" onClick={() => setStatus.mutate({ ids: selected, status: 'ACTIVE' })}>
            Activate
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setStatus.mutate({ ids: selected, status: 'ARCHIVED' })}>
            Archive
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
            Clear selection
          </Button>
        </div>
      ) : (
        <label className="block max-w-sm">
          <span className="sr-only">Search products</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search products…"
            className="h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-base sm:text-sm"
          />
        </label>
      )}
      {isLoading ? (
        <TableSkeleton rows={8} cols={6} />
      ) : isError ? (
        <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
          Couldn&apos;t load products.
        </Alert>
      ) : (
        <div className={isFetching ? 'opacity-60 transition-opacity' : undefined}>
          <Table caption="Your products">
            <THead>
              <tr>
                <Th className="w-12">
                  <Checkbox
                    aria-label="Select all products on this page"
                    checked={allChecked}
                    indeterminate={!allChecked && rows.some((r) => selected.includes(r.id))}
                    onChange={(e) => setSelected(e.target.checked ? rows.map((r) => r.id) : [])}
                  />
                </Th>
                <Th>Product</Th>
                <Th>Status</Th>
                <Th numeric>Price</Th>
                <Th numeric>Stock</Th>
                <Th>Updated</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </THead>
            <tbody>
              {rows.length === 0 ? (
                <TableEmpty colSpan={7}>
                  {tab === 'ALL' && !debounced ? (
                    <EmptyState
                      icon={Package}
                      title="Add your first product"
                      description="Products you create start as drafts. Publish them once your store is approved."
                      action={
                        <Button asChild>
                          <Link href="/vendor/products/new">Add product</Link>
                        </Button>
                      }
                    />
                  ) : (
                    <EmptyState title="Nothing to show" action={<Button variant="secondary" onClick={() => { setTab('ALL'); setQ(''); }}>Reset filters</Button>} />
                  )}
                </TableEmpty>
              ) : (
                rows.map((p) => {
                  const variants = p.variants ?? [];
                  const stock = variants.reduce((s, v) => s + v.stock, 0);
                  return (
                    <Tr key={p.id} selected={selected.includes(p.id)}>
                      <Td>
                        <Checkbox
                          aria-label={`Select ${p.title}`}
                          checked={selected.includes(p.id)}
                          onChange={(e) => setSelected((s) => (e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id)))}
                        />
                      </Td>
                      <Td>
                        <span className="flex items-center gap-3">
                          <span className="relative size-10 shrink-0 overflow-hidden rounded-md bg-surface-sunken">
                            <SmartImage src={p.images?.[0]?.url} alt="" fill sizes="40px" className="object-cover" />
                          </span>
                          <span className="min-w-0">
                            <Link href={`/vendor/products/${p.id}`} prefetch={false} className="line-clamp-1 font-medium text-fg hover:underline">
                              {p.title}
                            </Link>
                            <span className="block text-xs text-fg-muted">{variants.length} variant{variants.length === 1 ? '' : 's'}</span>
                          </span>
                        </span>
                      </Td>
                      <Td>
                        <StatusBadge entry={productStatus[p.status]} />
                      </Td>
                      <Td numeric>{formatPriceRange(variants.map((v) => v.priceCents))}</Td>
                      <Td numeric className={stock === 0 ? 'text-danger-text' : stock <= 5 ? 'text-warning-text' : undefined}>
                        {formatNumber(stock)}
                      </Td>
                      <Td className="whitespace-nowrap text-fg-muted">{formatRelative(p.updatedAt)}</Td>
                      <Td>
                        <DM.Root modal={false}>
                          <DM.Trigger className="inline-flex size-10 items-center justify-center rounded-md hover:bg-fg/5" aria-label={`Actions for ${p.title}`}>
                            <MoreHorizontal className="size-5" aria-hidden="true" />
                          </DM.Trigger>
                          <DM.Portal>
                            <DM.Content align="end" className="z-dropdown w-48 rounded-lg border border-line bg-surface-raised p-1 shadow-md">
                              <DM.Item className={menuItem} onSelect={() => router.push(`/vendor/products/${p.id}`)}>
                                Edit
                              </DM.Item>
                              {p.status === 'ACTIVE' ? (
                                <DM.Item className={menuItem} onSelect={() => window.open(`/products/${p.slug}`, '_blank')}>
                                  View on store
                                </DM.Item>
                              ) : null}
                              {p.status !== 'ARCHIVED' && p.status !== 'BLOCKED' ? (
                                <DM.Item className={menuItem} onSelect={() => setConfirm({ p, action: 'archive' })}>
                                  Archive
                                </DM.Item>
                              ) : null}
                              {p.status === 'DRAFT' ? (
                                <DM.Item className={`${menuItem} text-danger-text`} onSelect={() => setConfirm({ p, action: 'delete' })}>
                                  Delete
                                </DM.Item>
                              ) : null}
                            </DM.Content>
                          </DM.Portal>
                        </DM.Root>
                      </Td>
                    </Tr>
                  );
                })
              )}
            </tbody>
          </Table>
          {data ? <Pagination className="mt-4" page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} limit={data.meta.limit} onPageChange={setPage} /> : null}
        </div>
      )}
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.action === 'delete' ? `Delete ${confirm.p.title}?` : `Archive ${confirm?.p.title}?`}
        description={
          confirm?.action === 'delete'
            ? 'This draft and its images will be permanently deleted.'
            : 'It will be hidden from your store. You can restore it any time.'
        }
        confirmLabel={confirm?.action === 'delete' ? 'Delete product' : 'Archive'}
        loading={setStatus.isPending || del.isPending}
        onConfirm={() => {
          if (!confirm) return;
          if (confirm.action === 'delete') del.mutate(confirm.p.id);
          else setStatus.mutate({ ids: [confirm.p.id], status: 'ARCHIVED' });
        }}
      />
    </>
  );
}
