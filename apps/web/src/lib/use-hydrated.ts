'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/** false during SSR and the hydration pass, true once React owns the DOM. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
