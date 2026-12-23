'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { Toaster } from '@/components/ui/toast';
import { bootstrapAuth } from '@/lib/auth/hooks';
import { getQueryClient } from '@/lib/query-client';
import { toast } from '@/lib/toast';
import { useCartUi } from '@/lib/cart/ui-store';

function OnlineStatus() {
  useEffect(() => {
    const off = () => toast.warning("You're offline.", { body: "We'll reconnect automatically.", duration: 0 });
    const on = () => toast.success("You're back online.");
    window.addEventListener('offline', off);
    window.addEventListener('online', on);
    return () => {
      window.removeEventListener('offline', off);
      window.removeEventListener('online', on);
    };
  }, []);
  return null;
}

function CartAnnouncer() {
  const msg = useCartUi((s) => s.announcement);
  return (
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {msg}
    </div>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  const queryClient = getQueryClient();
  useEffect(() => {
    void bootstrapAuth();
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster />
      <CartAnnouncer />
      <OnlineStatus />
    </QueryClientProvider>
  );
}
