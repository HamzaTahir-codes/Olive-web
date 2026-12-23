'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { cartApi } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/client';
import type { Cart } from '@/lib/api/types';
import { useAuthStore } from '@/lib/auth/store';
import { qk } from '@/lib/query-client';
import { toast } from '@/lib/toast';
import { ensureCartSessionId, getCartSessionId } from './session';
import { type AddLineInput, EMPTY_CART, applyAdd, applyRemove, applyUpdate } from './logic';
import { useCartUi } from './ui-store';

/** Cart query. Guests without a session id have an empty cart (no request). */
export function useCart() {
  const status = useAuthStore((s) => s.status);
  const authed = status === 'authenticated';
  const ready = status === 'authenticated' || status === 'anonymous';
  return useQuery({
    queryKey: qk.cart,
    queryFn: async () => {
      if (!authed && !getCartSessionId()) return EMPTY_CART;
      const c = await cartApi.get();
      return c ?? EMPTY_CART;
    },
    enabled: ready,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    placeholderData: (prev) => prev,
  });
}

export function useAddToCart() {
  const qc = useQueryClient();
  const { bump, announce } = useCartUi.getState();
  return useMutation({
    mutationFn: async (input: AddLineInput) => {
      if (useAuthStore.getState().status !== 'authenticated') ensureCartSessionId();
      return cartApi.add(input.variant.id, input.quantity);
    },
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: qk.cart });
      const prev = qc.getQueryData<Cart>(qk.cart);
      const next = applyAdd(prev, input);
      qc.setQueryData(qk.cart, next);
      bump();
      announce(`Added ${input.product.title} ${input.variant.name} to cart. Cart has ${next.itemCount} items.`);
      // Toast at all sizes (a modal drawer would hide the page and header); the header cart button opens the drawer.
      toast.cart('Added to cart', {
        body: `${input.product.title} — ${input.variant.name}`,
        imageUrl: input.product.imageUrl,
        action: { label: 'View cart', href: '/cart' },
      });
      const expectedQty =
        (prev?.items.find((i) => i.variant.id === input.variant.id)?.quantity ?? 0) + input.quantity;
      return { prev, expectedQty };
    },
    onError: (err, _input, ctx) => {
      if (ctx?.prev !== undefined) qc.setQueryData(qk.cart, ctx.prev);
      toast.error("Couldn't add to cart", { body: isApiError(err) && err.status < 500 ? err.message : 'Please try again.' });
    },
    onSuccess: (cart, input, ctx) => {
      if (cart && Array.isArray(cart.items)) {
        qc.setQueryData(qk.cart, cart);
        const line = cart.items.find((i) => i.variant.id === input.variant.id);
        if (line && ctx && line.quantity < ctx.expectedQty) {
          toast.warning('Quantity updated', { body: `Only ${line.quantity} ${input.product.title} left.` });
        }
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.cart }),
  });
}

/** Quantity changes: optimistic instantly, request debounced 400ms per line, last value wins. */
export function useUpdateCartLine() {
  const qc = useQueryClient();
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const snapshots = useRef(new Map<string, Cart | undefined>());
  const errors = useRef(new Map<string, string>());

  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((id) => clearTimeout(id));
  }, []);

  const mutation = useMutation({
    mutationFn: ({ id, quantity }: { id: string; quantity: number }) => cartApi.update(id, quantity),
    onSuccess: (cart, { id }) => {
      snapshots.current.delete(id);
      if (cart && Array.isArray(cart.items)) qc.setQueryData(qk.cart, cart);
    },
    onError: (err, { id }) => {
      const snap = snapshots.current.get(id);
      snapshots.current.delete(id);
      if (snap) qc.setQueryData(qk.cart, snap);
      const line = snap?.items.find((i) => i.id === id);
      const msg =
        isApiError(err) && err.status === 409 && line
          ? `Only ${line.variant.stock} left — we updated your quantity.`
          : errorMessage(err, "Couldn't update quantity.");
      errors.current.set(id, msg);
      toast.error('Quantity not updated', { body: msg });
      void qc.invalidateQueries({ queryKey: qk.cart });
    },
  });

  const update = useCallback(
    (id: string, quantity: number) => {
      const current = qc.getQueryData<Cart>(qk.cart);
      if (!snapshots.current.has(id)) snapshots.current.set(id, current);
      errors.current.delete(id);
      qc.setQueryData(qk.cart, applyUpdate(current, id, quantity));
      const existing = timers.current.get(id);
      if (existing) clearTimeout(existing);
      timers.current.set(
        id,
        setTimeout(() => {
          timers.current.delete(id);
          mutation.mutate({ id, quantity });
        }, 400),
      );
    },
    [qc, mutation],
  );

  return { update, lineError: (id: string) => errors.current.get(id), isPending: mutation.isPending };
}

export function useRemoveCartLine() {
  const qc = useQueryClient();
  const add = useAddToCart();
  return useMutation({
    mutationFn: (id: string) => cartApi.remove(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: qk.cart });
      const prev = qc.getQueryData<Cart>(qk.cart);
      const line = prev?.items.find((i) => i.id === id);
      qc.setQueryData(qk.cart, applyRemove(prev, id));
      if (line) {
        toast.info(`Removed ${line.product.title}.`, {
          action: {
            label: 'Undo',
            onClick: () =>
              add.mutate({
                variant: line.variant,
                product: { ...line.product, imageUrl: line.product.imageUrl },
                quantity: line.quantity,
              }),
          },
        });
      }
      return { prev };
    },
    onError: (err, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.cart, ctx.prev);
      toast.error("Couldn't remove item", { body: errorMessage(err) });
    },
    onSuccess: (cart) => {
      if (cart && Array.isArray(cart.items)) qc.setQueryData(qk.cart, cart);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.cart }),
  });
}
