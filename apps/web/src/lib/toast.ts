import { create } from 'zustand';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info' | 'cart';
export interface ToastAction {
  label: string;
  onClick?: () => void;
  href?: string;
}
export interface ToastItem {
  id: number;
  variant: ToastVariant;
  title: string;
  body?: string;
  action?: ToastAction;
  imageUrl?: string | null;
  /** ms; 0 = persist until dismissed */
  duration: number;
}

interface ToastState {
  toasts: ToastItem[];
  push: (t: Omit<ToastItem, 'id' | 'duration'> & { duration?: number }) => number;
  dismiss: (id: number) => void;
}

let seq = 0;

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (t) => {
    const id = ++seq;
    // 5s default, 8s with action, errors persist (DESIGN_SYSTEM §5.11).
    const duration = t.duration ?? (t.variant === 'error' ? 0 : t.action ? 8000 : 5000);
    set((s) => ({ toasts: [{ ...t, id, duration }, ...s.toasts].slice(0, 3) }));
    return id;
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

type Opts = { body?: string; action?: ToastAction; imageUrl?: string | null; duration?: number };
const mk = (variant: ToastVariant) => (title: string, opts: Opts = {}) =>
  useToastStore.getState().push({ variant, title, ...opts });

export const toast = {
  success: mk('success'),
  error: mk('error'),
  warning: mk('warning'),
  info: mk('info'),
  cart: mk('cart'),
  dismiss: (id: number) => useToastStore.getState().dismiss(id),
};
