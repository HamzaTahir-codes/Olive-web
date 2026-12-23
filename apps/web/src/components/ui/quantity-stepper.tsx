'use client';

import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = 99,
  label = 'Quantity',
  size = 'md',
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const clamp = (n: number) => Math.max(min, Math.min(max, Number.isFinite(n) ? n : min));
  const btn =
    'inline-flex items-center justify-center rounded-pill text-fg hover:bg-fg/5 disabled:text-fg-subtle disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  const h = size === 'sm' ? 'h-9' : 'h-11';
  const w = size === 'sm' ? 'w-9' : 'w-11';
  return (
    <div className={cn('inline-flex items-center rounded-pill border border-line-strong bg-surface', h, className)} role="group" aria-label={label}>
      <button type="button" className={cn(btn, h, w)} onClick={() => onChange(clamp(value - 1))} disabled={value <= min} aria-label="Decrease quantity">
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={label}
        value={value}
        onChange={(e) => {
          const n = parseInt(e.target.value.replace(/\D/g, ''), 10);
          if (!Number.isNaN(n)) onChange(clamp(n));
        }}
        className="w-10 bg-transparent text-center text-base tabular-nums text-fg focus-visible:outline-none sm:text-sm"
      />
      <button
        type="button"
        className={cn(btn, h, w)}
        onClick={() => onChange(clamp(value + 1))}
        disabled={value >= max}
        aria-label="Increase quantity"
        title={value >= max ? 'Max available' : undefined}
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
