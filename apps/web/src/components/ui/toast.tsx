'use client';

import { AlertTriangle, CheckCircle2, Info, ShoppingBag, X, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { type ToastItem, useToastStore } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { SmartImage } from './smart-image';

const variants = {
  success: { Icon: CheckCircle2, bar: 'bg-success', icon: 'text-success-text' },
  error: { Icon: XCircle, bar: 'bg-danger', icon: 'text-danger-text' },
  warning: { Icon: AlertTriangle, bar: 'bg-warning', icon: 'text-warning-text' },
  info: { Icon: Info, bar: 'bg-info', icon: 'text-info-text' },
  cart: { Icon: ShoppingBag, bar: 'bg-primary', icon: 'text-primary' },
};

function ToastCard({ t }: { t: ToastItem }) {
  const dismiss = useToastStore((s) => s.dismiss);
  const [paused, setPaused] = useState(false);
  const remaining = useRef(t.duration);
  const started = useRef(Date.now());

  useEffect(() => {
    if (!t.duration || paused) return;
    started.current = Date.now();
    const id = setTimeout(() => dismiss(t.id), remaining.current);
    return () => {
      clearTimeout(id);
      remaining.current -= Date.now() - started.current;
    };
  }, [paused, t.duration, t.id, dismiss]);

  const v = variants[t.variant];
  return (
    <div
      role={t.variant === 'error' ? 'alert' : 'status'}
      aria-live={t.variant === 'error' ? 'assertive' : 'polite'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="relative flex gap-3 overflow-hidden rounded-xl border border-line bg-surface-raised p-4 pl-5 shadow-lg animate-toast-in"
    >
      <span className={cn('absolute inset-y-0 left-0 w-1', v.bar)} aria-hidden="true" />
      {t.variant === 'cart' && t.imageUrl ? (
        <span className="relative size-12 shrink-0 overflow-hidden rounded-md bg-surface-sunken">
          <SmartImage src={t.imageUrl} alt="" fill sizes="48px" className="object-cover" />
        </span>
      ) : (
        <v.Icon className={cn('mt-0.5 size-5 shrink-0', v.icon)} aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-fg">{t.title}</p>
        {t.body ? <p className="mt-0.5 text-sm text-fg-muted">{t.body}</p> : null}
        {t.action ? (
          t.action.href ? (
            <Link
              href={t.action.href}
              onClick={() => dismiss(t.id)}
              className="mt-1 inline-block text-sm font-medium text-link underline underline-offset-4 hover:text-link-hover"
            >
              {t.action.label}
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => {
                t.action?.onClick?.();
                dismiss(t.id);
              }}
              className="mt-1 text-sm font-medium text-link underline underline-offset-4 hover:text-link-hover"
            >
              {t.action.label}
            </button>
          )
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => dismiss(t.id)}
        aria-label="Dismiss notification"
        className="-m-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-fg-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

/** Toast viewport (DESIGN_SYSTEM §5.11): max 3, newest on top, pause on hover/focus. */
export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  return (
    <section
      aria-label="Notifications"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-toast flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:w-96 [&>*]:pointer-events-auto"
    >
      {toasts.map((t) => (
        <ToastCard key={t.id} t={t} />
      ))}
    </section>
  );
}
