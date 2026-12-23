'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Textarea } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { RatingInput, RatingStars, Stars } from '@/components/ui/rating-stars';
import { ReviewSkeleton } from '@/components/ui/skeleton';
import { catalogApi } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/client';
import type { Review, ReviewsResponse } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/hooks';
import { formatDate, formatNumber } from '@/lib/format';
import { qk } from '@/lib/query-client';
import { toast } from '@/lib/toast';
import { reviewAuthor } from '@/lib/reviews';
export { reviewAuthor };



export function ReviewItem({ r }: { r: Review }) {
  return (
    <li className="py-5">
      <Stars value={r.rating} size="md" />
      <span className="sr-only">Rated {r.rating} out of 5</span>
      {r.title ? <h3 className="mt-2 font-sans text-base font-semibold text-fg">{r.title}</h3> : null}
      <p className="mt-1 text-xs text-fg-muted">
        {reviewAuthor(r)}
        {(r.verifiedPurchase ?? r.verified) ? (
          <>
            {' · '}
            <Badge variant="success" className="align-middle">
              Verified purchase
            </Badge>
          </>
        ) : null}
        {' · '}
        <time dateTime={r.createdAt}>{formatDate(r.createdAt)}</time>
      </p>
      {r.body ? <p className="mt-2 max-w-prose whitespace-pre-line text-sm text-fg">{r.body}</p> : null}
    </li>
  );
}

const schema = z.object({
  rating: z.number().int().min(1, 'Choose a rating.').max(5),
  title: z.string().trim().min(1, 'Enter a title.').max(120),
  body: z.string().trim().min(20, 'Tell other olive lovers a bit more (at least 20 characters).').max(2000),
});
type FormValues = z.infer<typeof schema>;

function WriteReviewModal({ slug, open, onOpenChange }: { slug: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { rating: 0, title: '', body: '' } });
  const m = useMutation({
    mutationFn: (v: FormValues) => catalogApi.createReview(slug, v),
    onSuccess: () => {
      toast.success('Thanks for your review.');
      onOpenChange(false);
      form.reset();
      void qc.invalidateQueries({ queryKey: ['reviews', slug] });
    },
    onError: (e) => {
      if (isApiError(e) && e.status === 403)
        setServerError('Only verified buyers can review. Bought this? Sign in with the account you ordered with.');
      else if (isApiError(e) && e.status === 409) setServerError("You've already reviewed this product.");
      else setServerError(errorMessage(e));
    },
  });
  const body = form.watch('body');
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Write a review">
      <form noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-4">
        {serverError ? (
          <Alert variant="danger" live>
            {serverError}
          </Alert>
        ) : null}
        <Controller
          control={form.control}
          name="rating"
          render={({ field, fieldState }) => <RatingInput value={field.value} onChange={field.onChange} error={fieldState.error?.message} />}
        />
        <Input label="Title" required {...form.register('title')} error={form.formState.errors.title?.message} />
        <Textarea
          label="Your review"
          required
          maxLength={2000}
          showCount
          value={body}
          {...form.register('body')}
          error={form.formState.errors.body?.message}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={m.isPending}>
            Submit review
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function ProductReviews({
  slug,
  initial,
  ratingAvg,
  ratingCount,
}: {
  slug: string;
  initial: ReviewsResponse | null;
  ratingAvg: number;
  ratingCount: number;
}) {
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const { isAuthenticated } = useAuth();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: qk.reviews(slug, page),
    queryFn: () => catalogApi.reviews(slug, page),
    initialData: page === 1 && initial ? initial : undefined,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  const reviews = data?.data ?? [];
  const dist = data?.summary?.distribution ?? data?.meta?.distribution;
  const total = data?.summary?.ratingCount ?? ratingCount;

  const writeBtn = isAuthenticated ? (
    <Button variant="secondary" onClick={() => setOpen(true)}>
      Write a review
    </Button>
  ) : (
    <Button asChild variant="secondary">
      <Link href={`/login?next=${encodeURIComponent(`/products/${slug}#reviews`)}`}>Sign in to write a review</Link>
    </Button>
  );

  return (
    <section id="reviews" aria-labelledby="reviews-h" className="scroll-mt-32">
      <h2 id="reviews-h" className="text-display-sm font-medium">
        Reviews <span className="font-sans text-lg text-fg-muted">({formatNumber(total)})</span>
      </h2>
      <div className="mt-6 grid gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-4">
          {total > 0 ? (
            <div>
              <p className="font-display text-5xl font-medium tabular-nums">{(data?.summary?.ratingAvg ?? ratingAvg).toFixed(1)}</p>
              <RatingStars value={data?.summary?.ratingAvg ?? ratingAvg} count={total} size="lg" showValue={false} />
              {dist ? (
                <ul className="mt-4 space-y-1.5">
                  {[5, 4, 3, 2, 1].map((s) => {
                    const n = dist[String(s)] ?? 0;
                    return (
                      <li key={s} className="flex items-center gap-2 text-xs">
                        <span className="w-6 tabular-nums">{s}★</span>
                        <span className="h-2 flex-1 overflow-hidden rounded-pill bg-surface-sunken">
                          <span className="block h-full bg-rating" style={{ width: `${total ? (n / total) * 100 : 0}%` }} />
                        </span>
                        <span className="w-8 text-right tabular-nums text-fg-muted">{n}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          ) : null}
          {writeBtn}
          {!isAuthenticated ? <p className="text-xs text-fg-muted">Only verified buyers can review.</p> : null}
        </div>
        <div className="lg:col-span-8">
          {isLoading ? (
            <>
              <ReviewSkeleton />
              <ReviewSkeleton />
            </>
          ) : isError ? (
            <Alert variant="danger" action={<Button variant="secondary" size="sm" onClick={() => refetch()}>Try again</Button>}>
              Couldn&apos;t load reviews.
            </Alert>
          ) : reviews.length === 0 ? (
            <EmptyState icon={MessageSquare} headingLevel="h3" title="No reviews yet" description="Bought this? Share what you think with other olive lovers." className="py-6" />
          ) : (
            <>
              <ul className="divide-y divide-line">
                {reviews.map((r) => (
                  <ReviewItem key={r.id} r={r} />
                ))}
              </ul>
              {data?.meta ? <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onPageChange={setPage} className="mt-4" /> : null}
            </>
          )}
        </div>
      </div>
      <WriteReviewModal slug={slug} open={open} onOpenChange={setOpen} />
    </section>
  );
}
