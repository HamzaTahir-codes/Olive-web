'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type WishlistEntry, wishlistApi } from '@/lib/api/endpoints';
import type { ProductCardData } from '@/lib/api/types';
import { useAuthStore } from '@/lib/auth/store';
import { qk } from '@/lib/query-client';
import { toast } from '@/lib/toast';

export function useWishlist() {
  const authed = useAuthStore((s) => s.status === 'authenticated');
  return useQuery({ queryKey: qk.wishlist, queryFn: wishlistApi.list, enabled: authed, staleTime: 60_000 });
}

export function useIsWishlisted(productId: string): boolean {
  const { data } = useWishlist();
  return !!data?.some((e) => e.product.id === productId);
}

/** Optimistic heart toggle; signed-out users are sent to login with a `wish` intent. */
export function useToggleWishlist() {
  const qc = useQueryClient();
  const router = useRouter();
  const m = useMutation({
    mutationFn: ({ product, on }: { product: Pick<ProductCardData, 'id'> & Partial<ProductCardData>; on: boolean }) =>
      on ? wishlistApi.add(product.id) : wishlistApi.remove(product.id),
    onMutate: async ({ product, on }) => {
      await qc.cancelQueries({ queryKey: qk.wishlist });
      const prev = qc.getQueryData<WishlistEntry[]>(qk.wishlist);
      const base = prev ?? [];
      const next = on
        ? [{ product: product as ProductCardData, addedAt: new Date().toISOString() }, ...base.filter((e) => e.product.id !== product.id)]
        : base.filter((e) => e.product.id !== product.id);
      qc.setQueryData(qk.wishlist, next);
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.wishlist, ctx.prev);
      toast.error("Couldn't update wishlist", { body: 'Please try again.' });
    },
    onSuccess: (_r, { product, on }) => {
      if (on) toast.success('Saved to wishlist', { action: { label: 'View wishlist', href: '/account/wishlist' } });
      else
        toast.info('Removed from wishlist.', {
          action: { label: 'Undo', onClick: () => m.mutate({ product, on: true }) },
        });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.wishlist }),
  });

  return (product: Pick<ProductCardData, 'id'> & Partial<ProductCardData>, on: boolean) => {
    if (useAuthStore.getState().status !== 'authenticated') {
      const here = window.location.pathname + window.location.search;
      const sep = here.includes('?') ? '&' : '?';
      router.push(`/login?next=${encodeURIComponent(`${here}${sep}wish=${product.id}`)}`);
      return;
    }
    m.mutate({ product, on });
  };
}
