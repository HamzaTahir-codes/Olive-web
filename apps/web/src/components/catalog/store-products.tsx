'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Store } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { ProductCard } from '@/components/ui/product-card';
import { productGridClass } from '@/components/ui/skeleton';
import { catalogApi } from '@/lib/api/endpoints';
import type { Paginated, ProductCardData, SortOption } from '@/lib/api/types';
import { formatNumber } from '@/lib/format';
import { SORT_LABELS } from '@/lib/listing';
import { cn } from '@/lib/utils';

/** Storefront grid: ISR first page from the server, then client-side sort/pagination (keeps the page static). */
export function StoreProducts({ slug, vendorName, initial }: { slug: string; vendorName: string; initial: Paginated<ProductCardData> }) {
  const [sort, setSort] = useState<SortOption>('rating');
  const [page, setPage] = useState(1);
  const isInitial = sort === 'rating' && page === 1;
  const { data, isFetching } = useQuery({
    queryKey: ['vendor-products', slug, sort, page],
    queryFn: () => catalogApi.vendorProducts(slug, { sort, page, limit: 24 }),
    initialData: isInitial ? initial : undefined,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  const result = data ?? initial;
  if (initial.meta.total === 0 && result.data.length === 0)
    return (
      <EmptyState
        icon={Store}
        title="This store is getting ready"
        description={`${vendorName} is preparing their first products.`}
        action={
          <Button asChild>
            <Link href="/growers">Browse other growers</Link>
          </Button>
        }
      />
    );
  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-3">
        <p className="text-sm text-fg-muted" aria-live="polite">
          {formatNumber(result.meta.total)} products
        </p>
        <label className="flex items-center gap-2 text-sm text-fg-muted">
          Sort
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as SortOption);
              setPage(1);
            }}
            className="h-11 rounded-md border border-line-strong bg-surface px-3 text-base text-fg sm:text-sm"
          >
            {(['rating', 'newest', 'price_asc', 'price_desc'] as SortOption[]).map((s) => (
              <option key={s} value={s}>
                {SORT_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ul className={cn(productGridClass, 'lg:grid-cols-4 xl:grid-cols-5 transition-opacity', isFetching && !isInitial && 'opacity-60')}>
        {result.data.map((p, i) => (
          <li key={p.id}>
            <ProductCard product={p} priority={i < 4 && page === 1} />
          </li>
        ))}
      </ul>
      <Pagination
        className="mt-10"
        page={result.meta.page}
        totalPages={result.meta.totalPages}
        total={result.meta.total}
        limit={result.meta.limit}
        onPageChange={(p) => {
          setPage(p);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
}
