'use client';

import Link from 'next/link';
import { QuantityStepper } from '@/components/ui/quantity-stepper';
import { SmartImage } from '@/components/ui/smart-image';
import type { CartLine } from '@/lib/api/types';
import { useRemoveCartLine, useUpdateCartLine } from '@/lib/cart/hooks';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';

export function CartLineItem({ line, compact = false, onNavigate }: { line: CartLine; compact?: boolean; onNavigate?: () => void }) {
  const { update, lineError } = useUpdateCartLine();
  const remove = useRemoveCartLine();
  const max = Math.max(1, Math.min(99, line.variant.stock || 99));
  const err = lineError(line.id);
  const unavailable = line.available === false;
  return (
    <li className={cn('flex gap-4 py-4', line.pending && 'opacity-80')}>
      <Link
        href={`/products/${line.product.slug}`}
        onClick={onNavigate}
        tabIndex={-1}
        aria-hidden="true"
        className="relative size-20 shrink-0 overflow-hidden rounded-md bg-surface-sunken"
      >
        <SmartImage src={line.product.imageUrl} alt="" fill sizes="80px" className="object-cover" />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={`/products/${line.product.slug}`} onClick={onNavigate} className="line-clamp-2 text-sm font-medium text-fg hover:underline">
              {line.product.title}
            </Link>
            <p className="text-xs text-fg-muted">
              {line.variant.name} · {formatPrice(line.variant.priceCents)} each
            </p>
          </div>
          <p className="text-sm font-semibold tabular-nums text-fg">{formatPrice(line.lineTotalCents)}</p>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <QuantityStepper
            size={compact ? 'sm' : 'md'}
            value={line.quantity}
            max={max}
            onChange={(q) => update(line.id, q)}
            label={`Quantity for ${line.product.title}`}
          />
          <button
            type="button"
            onClick={() => remove.mutate(line.id)}
            disabled={line.pending}
            className="inline-flex min-h-touch items-center rounded-md px-2 text-sm font-medium text-danger-text hover:bg-danger-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Remove<span className="sr-only"> {line.product.title}</span>
          </button>
        </div>
        {line.variant.stock > 0 && line.variant.stock <= 5 ? <p className="mt-1 text-xs text-warning-text">Only {line.variant.stock} left</p> : null}
        {unavailable ? <p className="mt-1 text-xs text-danger-text">This item is no longer available in this quantity.</p> : null}
        {err ? <p className="mt-1 text-xs text-danger-text">{err}</p> : null}
      </div>
    </li>
  );
}
