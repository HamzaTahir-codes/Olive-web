import { create } from 'zustand';
import type { User } from '@/lib/api/types';

export type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'anonymous';

interface AuthState {
  /** Access token lives ONLY in memory (never localStorage) — refresh cookie restores it. */
  accessToken: string | null;
  user: User | null;
  status: AuthStatus;
  setSession: (accessToken: string, user?: User | null) => void;
  setUser: (user: User) => void;
  setStatus: (status: AuthStatus) => void;
  clear: () => void;
}

/** Non-sensitive hint so anonymous visitors don't hit /auth/refresh on every page load. */
export const SESSION_HINT_KEY = 'olivia-has-session';

function setHint(on: boolean) {
  try {
    if (typeof window === 'undefined') return;
    if (on) window.localStorage.setItem(SESSION_HINT_KEY, '1');
    else window.localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function hasSessionHint(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: null,
  user: null,
  status: 'idle',
  setSession: (accessToken, user) => {
    setHint(true);
    set({ accessToken, user: user ?? get().user, status: 'authenticated' });
  },
  setUser: (user) => set({ user }),
  setStatus: (status) => set({ status }),
  clear: () => {
    setHint(false);
    set({ accessToken: null, user: null, status: 'anonymous' });
  },
}));
