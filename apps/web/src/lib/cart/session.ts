import { uuid } from '@/lib/utils';

export const CART_SESSION_KEY = 'olivia-cart-session';

/** Returns the guest cart session id if one exists (never creates). */
export function getCartSessionId(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(CART_SESSION_KEY);
  } catch {
    return null;
  }
}

/** Lazily creates the guest cart session id on first add-to-cart. */
export function ensureCartSessionId(): string | null {
  const existing = getCartSessionId();
  if (existing) return existing;
  try {
    const id = uuid();
    window.localStorage.setItem(CART_SESSION_KEY, id);
    return id;
  } catch {
    return null;
  }
}

export function clearCartSessionId() {
  try {
    window.localStorage.removeItem(CART_SESSION_KEY);
  } catch {
    /* ignore */
  }
}
