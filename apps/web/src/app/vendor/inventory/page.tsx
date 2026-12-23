'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { PageHeader, StatusTabs } from '@/components/dashboard/shell';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Table, TableEmpty, Td, Th, THead, Tr } from '@/components/ui/table';
import { vendorApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import type { VendorProduct } from '@/lib/api/types';
import { stockStatus } from '@/lib/status';
import { toast } from '@/lib/toast';

type Filter = 'all' | 'low' | 'out';

async function allProducts(): Promise<VendorProduct[]> {
  const out: VendorProduct[] = [];
  for (let page = 1; page <= 10; page++) {
    const r = await vendorApi.products({ page, limit: 100 });
    out.push(...r.data);
    if (page >= r.meta.totalPages) break;
  }
  return out;
}

export default function InventoryPage() {
  const qc = useQueryClient();
  const initialFilter = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('filter') === 'low' ? 'low' : 'all';
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['vendor', 'inventory'], queryFn: allProducts });

  const rows = useMemo(
    () =>
      (data ?? []).flatMap((p) =>
        (p.variants ?? []).map((v) => ({ product: p, variant: v })),
      ),
    [data],
  );
  const visible = rows.filter(({ variant }) => {
    const stock = changes[variant.id] !== undefined ? Number(changes[variant.id]) : variant.stock;
    if (filter === 'low') return stock > 0 && stock <= 5;
    if (filter === 'out') return stock <= 0;
    return true;
  });
  const changed = Object.entries(changes).filter(([id, v]) => {
    const orig = rows.find((r) => r.variant.id === id)?.variant.stock;
    return /^\d+$/.test(v) && Number(v) !== orig;
  });

  const save = useMutation({
    mutationFn: () => vendorApi.updateInventory(changed.map(([variantId, v]) => ({ variantId, stock: Number(v) }))),
    onSuccess: () => {
      toast.success(`Stock updated for ${changed.length} variants.`);
      setChanges({});
      setRowErrors({});
      void qc.invalidateQueries({ queryKey: ['vendor', 'inventory'] });
      void qc.invalidateQueries({ queryKey: ['vendor', 'products'] });
    },
    onError: (e) => {
      toast.error("Couldn't save changes", { body: errorMessage(e) });
      setRowErrors(Object.fromEntries(changed.map(([id]) => [id, 'Not saved'])));
    },
  });

  const onKey = (e: KeyboardEvent<HTMLInputElement>, idx: number) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const next = document.querySelector<HTMLInputElement>(`[data-stock-idx="${idx + (e.key === 'ArrowDown' ? 1 : -1)}"]`);
    next?.focus();
    next?.select();
  };

  return (
    <>
      <PageHeader title="Inventory" description="Edit stock inline, then save all changes at once." />
      <StatusTabs<Filter>
        label="Stock filter"
        value={filter}
        onChange={setFilter}
        tabs={[
          { value: 'all', label: 'All' },
          { value: 'low', label: 'Low stock' },
          { value: 'out', label: 'Out of stock' },
        ]}
      />
      {isLoading ? (
        <TableSkeleton rows={8} cols={5} />
      ) : isError ? (
        <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
          Couldn&apos;t load inventory.
        </Alert>
      ) : (
        <Table caption="Inventory by variant">
          <THead>
            <tr>
              <Th>Product</Th>
              <Th>Variant</Th>
              <Th>SKU</Th>
              <Th numeric>Stock</Th>
              <Th>Status</Th>
            </tr>
          </THead>
          <tbody>
            {visible.length === 0 ? (
              <TableEmpty colSpan={5}>
                <EmptyState title="Nothing to show" action={<Button variant="secondary" onClick={() => setFilter('all')}>Reset filters</Button>} />
              </TableEmpty>
            ) : (
              visible.map(({ product, variant }, idx) => {
                const val = changes[variant.id] ?? String(variant.stock);
                const n = Number(val);
                return (
                  <Tr key={variant.id} selected={changes[variant.id] !== undefined && n !== variant.stock}>
                    <Td className="font-medium">{product.title}</Td>
                    <Td>{variant.name}</Td>
                    <Td className="font-mono text-xs">{variant.sku}</Td>
                    <Td numeric>
                      <input
                        data-stock-idx={idx}
                        inputMode="numeric"
                        aria-label={`Stock for ${product.title} ${variant.name}`}
                        value={val}
                        onKeyDown={(e) => onKey(e, idx)}
                        onChange={(e) => setChanges((c) => ({ ...c, [variant.id]: e.target.value.replace(/[^\d]/g, '') }))}
                        className="h-10 w-24 rounded-md border border-line-strong bg-surface px-2 text-right tabular-nums"
                      />
                      {rowErrors[variant.id] ? <span className="block text-xs text-danger-text">{rowErrors[variant.id]}</span> : null}
                    </Td>
                    <Td>
                      <StatusBadge entry={stockStatus(Number.isFinite(n) ? n : variant.stock)} />
                    </Td>
                  </Tr>
                );
              })
            )}
          </tbody>
        </Table>
      )}
      {changed.length ? (
        <div className="sticky bottom-4 z-sticky flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-raised p-3 shadow-lg">
          <p className="text-sm font-medium">{changed.length} change{changed.length === 1 ? '' : 's'}</p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setChanges({})}>
              Discard
            </Button>
            <Button onClick={() => save.mutate()} loading={save.isPending}>
              Save changes
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}
