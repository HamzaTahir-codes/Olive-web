'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { authApi, cartApi, notificationsApi, wishlistApi } from '@/lib/api/endpoints';
import type { AuthResponse, Role } from '@/lib/api/types';
import { clearCartSessionId, getCartSessionId } from '@/lib/cart/session';
import { qk } from '@/lib/query-client';
import { toast } from '@/lib/toast';
import { firstName } from '@/lib/utils';
import { hasSessionHint, useAuthStore } from './store';

let bootPromise: Promise<void> | null = null;

/**
 * Restores the session once per page load from the refresh cookie.
 * `force` = always try (protected areas); otherwise only when we've seen a session before.
 */
export function bootstrapAuth(force = false): Promise<void> {
  const s = useAuthStore.getState();
  if (s.status === 'authenticated') return Promise.resolve();
  if (!force && !hasSessionHint()) {
    if (s.status === 'idle') s.setStatus('anonymous');
    return Promise.resolve();
  }
  if (s.status === 'anonymous' && !force) return Promise.resolve();
  if (!bootPromise) {
    useAuthStore.getState().setStatus('loading');
    bootPromise = api
      .refresh()
      .then((token) => {
        if (!token) useAuthStore.getState().clear();
      })
      .finally(() => {
        bootPromise = null;
      });
  }
  return bootPromise;
}

export function useAuth() {
  const user = useAuthStore((s) => s.user);
  const status = useAuthStore((s) => s.status);
  return { user, status, isAuthenticated: status === 'authenticated', isLoading: status === 'idle' || status === 'loading' };
}

/** Wishlist intent stored across login (USER_FLOWS §5 `&wish=`). */
async function applyPostLoginIntents(next: string | null) {
  if (!next) return;
  try {
    const url = new URL(next, 'http://x');
    const wish = url.searchParams.get('wish');
    if (wish) await wishlistApi.add(wish);
  } catch {
    /* ignore */
  }
}

export function useSessionActions() {
  const qc = useQueryClient();
  const router = useRouter();

  /** After login/register: set session, merge guest cart, refresh caches. */
  const completeAuth = useCallback(
    async (res: AuthResponse, opts: { next?: string | null; welcome?: 'login' | 'register' } = {}) => {
      useAuthStore.getState().setSession(res.accessToken, res.user);
      const hadGuestCart = !!getCartSessionId();
      const guestCount = qc.getQueryData<{ itemCount: number }>(qk.cart)?.itemCount ?? 0;
      if (hadGuestCart) {
        try {
          const merged = await cartApi.merge();
          if (merged && Array.isArray(merged.items)) qc.setQueryData(qk.cart, merged);
        } catch {
          /* merge is best-effort; the login endpoint also merges when x-cart-session is sent */
        }
        clearCartSessionId();
        if (guestCount > 0) toast.info("We've added your saved cart items.");
      }
      await applyPostLoginIntents(opts.next ?? null);
      await qc.invalidateQueries();
      if (opts.welcome === 'register')
        toast.success(`Welcome to Olivia Market, ${firstName(res.user.name)}.`, {
          body: 'Check your inbox to confirm your email.',
        });
      else if (opts.welcome === 'login') toast.success(`Welcome back, ${firstName(res.user.name)}.`);
    },
    [qc],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      /* ignore */
    }
    useAuthStore.getState().clear();
    qc.clear();
    toast.info("You've signed out.");
    router.push('/');
  }, [qc, router]);

  return { completeAuth, logout };
}

export type GuardState = 'checking' | 'allowed' | 'forbidden';

/**
 * Client-side route guard (middleware can't see the in-memory token):
 * tries a refresh first, then redirects to /login?next=… if still anonymous.
 */
export function useRequireAuth(roles?: Role[]): { state: GuardState } {
  const router = useRouter();
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const [tried, setTried] = useState(status === 'authenticated');

  useEffect(() => {
    if (status === 'authenticated') {
      setTried(true);
      return;
    }
    let cancelled = false;
    bootstrapAuth(true).finally(() => {
      if (!cancelled) setTried(true);
    });
    return () => {
      cancelled = true;
    };
  }, [status]);

  useEffect(() => {
    if (!tried) return;
    if (useAuthStore.getState().status !== 'authenticated') {
      const next = window.location.pathname + window.location.search;
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    }
  }, [tried, status, router]);

  if (!tried || status !== 'authenticated' || !user) return { state: 'checking' };
  if (roles && !roles.includes(user.role)) return { state: 'forbidden' };
  return { state: 'allowed' };
}

/** Unread notifications count (polls every 60s only while tab visible). */
export function useUnreadCount() {
  const authed = useAuthStore((s) => s.status === 'authenticated');
  return useQuery({
    queryKey: [...qk.notifications, 'unread'],
    enabled: authed,
    queryFn: async () => {
      const r = await notificationsApi.list({ limit: 50 });
      return r.unreadCount ?? r.data.filter((n) => !n.readAt).length;
    },
    refetchInterval: () => (typeof document !== 'undefined' && document.visibilityState === 'visible' ? 60_000 : false),
    staleTime: 30_000,
  });
}
