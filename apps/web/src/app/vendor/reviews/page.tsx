'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/dashboard/shell';
import { reviewAuthor } from '@/lib/reviews';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { Stars } from '@/components/ui/rating-stars';
import { ReviewSkeleton } from '@/components/ui/skeleton';
import { vendorApi } from '@/lib/api/endpoints';
import { formatDate } from '@/lib/format';
import { reviewStatus } from '@/lib/status';
import { useVendorMe } from '@/lib/vendor';

export default function VendorReviewsPage() {
  const [page, setPage] = useState(1);
  const [rating, setRating] = useState('');
  const { data: vendor } = useVendorMe();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['vendor', 'reviews', page],
    queryFn: () => vendorApi.reviews({ page }),
    placeholderData: keepPreviousData,
  });
  const rows = (data?.data ?? []).filter((r) => !rating || r.rating === Number(rating));
  const dist = [5, 4, 3, 2, 1].map((s) => ({ s, n: (data?.data ?? []).filter((r) => r.rating === s).length }));
  const maxN = Math.max(1, ...dist.map((d) => d.n));
  return (
    <>
      <PageHeader title="Reviews" />
      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <p className="text-sm text-fg-muted">Store rating</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{vendor ? vendor.ratingAvg.toFixed(1) : '—'}</p>
          {vendor ? <Stars value={vendor.ratingAvg} size="md" /> : null}
          <p className="mt-1 text-xs text-fg-muted">{vendor?.ratingCount ?? 0} reviews</p>
        </Card>
        <Card className="md:col-span-2">
          <ul className="space-y-1.5" aria-label="Rating distribution on this page">
            {dist.map(({ s, n }) => (
              <li key={s} className="flex items-center gap-2 text-xs">
                <span className="w-6">{s}★</span>
                <span className="h-2 flex-1 overflow-hidden rounded-pill bg-surface-sunken">
                  <span className="block h-full bg-rating" style={{ width: `${(n / maxN) * 100}%` }} />
                </span>
                <span className="w-6 text-right tabular-nums">{n}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Select
        label="Filter by rating"
        containerClassName="w-48"
        value={rating}
        onChange={(e) => setRating(e.target.value)}
        options={[{ value: '', label: 'All ratings' }, ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} stars` }))]}
      />
      {isLoading ? (
        <ReviewSkeleton />
      ) : isError ? (
        <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
          Couldn&apos;t load reviews.
        </Alert>
      ) : rows.length === 0 ? (
        <EmptyState icon={MessageSquare} title="No reviews yet" description="Reviews from verified buyers will show up here." />
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="rounded-lg border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {r.product ? (
                  <Link href={`/products/${r.product.slug}`} className="text-sm font-medium hover:underline">
                    {r.product.title}
                  </Link>
                ) : (
                  <span />
                )}
                <StatusBadge entry={r.status ? reviewStatus[r.status] : undefined} />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Stars value={r.rating} />
                <span className="sr-only">Rated {r.rating} out of 5</span>
                {r.title ? <span className="font-semibold">{r.title}</span> : null}
              </div>
              {r.body ? <p className="mt-1 text-sm">{r.body}</p> : null}
              <p className="mt-2 text-xs text-fg-muted">
                {reviewAuthor(r)} · {formatDate(r.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
      {data && data.meta.totalPages > 1 ? <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onPageChange={setPage} /> : null}
    </>
  );
}
