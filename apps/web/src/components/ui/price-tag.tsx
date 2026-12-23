import { discountPercent, formatPrice, isOnSale } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge } from './badge';

const sizes = {
  sm: 'text-sm',
  md: 'text-lg',
  lg: 'font-display text-3xl',
};

export interface PriceTagProps {
  priceCents: number;
  compareAtCents?: number | null;
  size?: keyof typeof sizes;
  from?: boolean;
  showBadge?: boolean;
  className?: string;
}

/** Price with optional compare-at (sale). Screen readers hear "Sale price $18.00, Original price $24.00". */
export function PriceTag({ priceCents, compareAtCents, size = 'sm', from = false, showBadge = false, className }: PriceTagProps) {
  const sale = isOnSale(priceCents, compareAtCents);
  return (
    <p className={cn('flex flex-wrap items-baseline gap-x-2 gap-y-1 tabular-nums', sizes[size], className)}>
      {from ? <span className="text-[0.875em] font-normal text-fg-muted">From</span> : null}
      {sale ? (
        <>
          <span className="font-semibold text-sale-text">
            <span className="sr-only">Sale price </span>
            {formatPrice(priceCents)}
          </span>
          <span className="text-[0.875em] text-fg-muted">
            <span className="sr-only">Original price </span>
            <s>{formatPrice(compareAtCents)}</s>
          </span>
          {showBadge ? (
            <Badge variant="sale" className="self-center">
              −{discountPercent(priceCents, compareAtCents)}%
            </Badge>
          ) : null}
        </>
      ) : (
        <span className="font-semibold text-fg">{formatPrice(priceCents)}</span>
      )}
    </p>
  );
}
