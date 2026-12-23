import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { CheckoutResult } from '@/lib/api/types';

interface CheckoutState {
  order: (CheckoutResult & { totalCents?: number; signature?: string }) | null;
  idempotencyKey: string | null;
  setOrder: (o: CheckoutState['order']) => void;
  setKey: (k: string | null) => void;
  reset: () => void;
}

/** Created (PENDING_PAYMENT) order survives refresh within the tab. */
export const useCheckoutStore = create<CheckoutState>()(
  persist(
    (set) => ({
      order: null,
      idempotencyKey: null,
      setOrder: (order) => set({ order }),
      setKey: (idempotencyKey) => set({ idempotencyKey }),
      reset: () => set({ order: null, idempotencyKey: null }),
    }),
    { name: 'olivia-checkout', storage: createJSONStorage(() => sessionStorage) },
  ),
);
