'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { useAuth } from '@/lib/auth/hooks';
import { formatPrice, dollarsToCents } from '@/lib/format';

/** "Start selling" → register (signed out) / apply / dashboard (existing vendors). */
export function StartSellingButton({ variant = 'accent', size = 'lg' }: Pick<ButtonProps, 'variant' | 'size'>) {
  const { user, isAuthenticated } = useAuth();
  const isVendor = !!user?.vendor || user?.role === 'VENDOR';
  const href = !isAuthenticated ? '/register?next=/sell/apply' : isVendor ? '/vendor' : '/sell/apply';
  return (
    <Button asChild variant={variant} size={size}>
      <Link href={href}>{isVendor ? 'Go to your dashboard' : 'Start selling'}</Link>
    </Button>
  );
}

export function FeeCalculator({ commissionPct = 10 }: { commissionPct?: number }) {
  const [price, setPrice] = useState('24');
  const cents = dollarsToCents(price) ?? 0;
  const earn = Math.round(cents * (1 - commissionPct / 100));
  return (
    <div className="rounded-2xl border border-line bg-surface p-6 md:p-8">
      <h2 className="text-display-sm font-medium">What you earn</h2>
      <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-end">
        <label className="block text-sm font-medium text-fg">
          Sale price
          <span className="relative mt-1.5 block">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted" aria-hidden="true">
              $
            </span>
            <input
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="h-11 w-40 rounded-md border border-line-strong bg-surface pl-7 pr-3 text-right text-base tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </span>
        </label>
        <p className="text-lg" aria-live="polite">
          You earn <span className="font-display text-3xl font-medium tabular-nums">{formatPrice(earn)}</span>
          <span className="block text-xs text-fg-muted">after the {commissionPct}% marketplace fee</span>
        </p>
      </div>
    </div>
  );
}
