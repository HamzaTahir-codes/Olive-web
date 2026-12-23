'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader, StatusTabs } from '@/components/dashboard/shell';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { Stars } from '@/components/ui/rating-stars';
import { ReviewSkeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import type { Paginated, Review, ReviewStatus } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { toast } from '@/lib/toast';

export default function AdminReviewsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<ReviewStatus>('VISIBLE');
  const [low, setLow] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const params = { status, page, limit: 25 };
  const key = ['admin', 'reviews', params];
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: key,
    queryFn: () => adminApi.reviews(params),
    placeholderData: keepPreviousData,
  });
  const m = useMutation({
    mutationFn: ({ ids, to }: { ids: string[]; to: ReviewStatus }) => Promise.all(ids.map((id) => adminApi.updateReview(id, { status: to }))),
    // Optimistic: move the row out of the current tab, Undo in toast (PERFORMANCE_UX §4).
    onMutate: async ({ ids }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<Paginated<Review>>(key);
      if (prev) qc.setQueryData(key, { ...prev, data: prev.data.filter((r) => !ids.includes(r.id)) });
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      toast.error("Couldn't update review", { body: errorMessage(e) });
    },
    onSuccess: (_r, v) => {
      setSelected([]);
      if (v.to === 'HIDDEN')
        toast.info(v.ids.length > 1 ? `${v.ids.length} reviews hidden.` : 'Review hidden.', {
          action: { label: 'Undo', onClick: () => m.mutate({ ids: v.ids, to: 'VISIBLE' }) },
        });
      else toast.success('Review restored.');
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['admin', 'reviews'] }),
  });
  const rows = (data?.data ?? []).filter((r) => !low || r.rating <= 2);
  return (
    <>
      <PageHeader title="Reviews" />
      <StatusTabs<ReviewStatus>
        label="Review status"
        value={status}
        onChange={(s) => {
          setStatus(s);
          setPage(1);
          setSelected([]);
        }}
        tabs={[
          { value: 'VISIBLE', label: 'Visible' },
          { value: 'HIDDEN', label: 'Hidden' },
        ]}
      />
      <div className="flex flex-wrap items-center gap-4">
        <Checkbox label="Low ratings only (2★ or less)" checked={low} onChange={(e) => setLow(e.target.checked)} />
        {selected.length && status === 'VISIBLE' ? (
          <Button size="sm" variant="danger-ghost" onClick={() => m.mutate({ ids: selected, to: 'HIDDEN' })}>
            Hide {selected.length} selected
          </Button>
        ) : null}
      </div>
      {isLoading ? (
        <ReviewSkeleton />
      ) : isError ? (
        <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
          Couldn&apos;t load reviews.
        </Alert>
      ) : rows.length === 0 ? (
        <EmptyState icon={MessageSquare} title="Nothing to show" />
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <article className="flex gap-3 rounded-lg border border-line bg-surface p-4">
                {status === 'VISIBLE' ? (
                  <Checkbox
                    aria-label={`Select review ${r.title ?? r.id}`}
                    checked={selected.includes(r.id)}
                    onChange={(e) => setSelected((s) => (e.target.checked ? [...s, r.id] : s.filter((x) => x !== r.id)))}
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  {r.product ? (
                    <Link href={`/products/${r.product.slug}`} className="text-sm font-medium hover:underline">
                      {r.product.title}
                    </Link>
                  ) : null}
                  <div className="mt-1 flex items-center gap-2">
                    <Stars value={r.rating} />
                    <span className="sr-only">Rated {r.rating} out of 5</span>
                    {r.title ? <span className="font-semibold">{r.title}</span> : null}
                  </div>
                  {r.body ? <p className="mt-1 text-sm">{r.body}</p> : null}
                  <p className="mt-2 text-xs text-fg-muted">
                    {r.user?.name ?? 'Customer'} · {formatDate(r.createdAt)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={status === 'VISIBLE' ? 'danger-ghost' : 'secondary'}
                  onClick={() => m.mutate({ ids: [r.id], to: status === 'VISIBLE' ? 'HIDDEN' : 'VISIBLE' })}
                >
                  {status === 'VISIBLE' ? 'Hide' : 'Restore'}
                </Button>
              </article>
            </li>
          ))}
        </ul>
      )}
      {data && data.meta.totalPages > 1 ? <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onPageChange={setPage} /> : null}
    </>
  );
}
