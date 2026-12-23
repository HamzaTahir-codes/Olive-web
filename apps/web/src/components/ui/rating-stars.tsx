'use client';

import { Star } from 'lucide-react';
import { useId, useState, type KeyboardEvent } from 'react';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

const px = { sm: 14, md: 16, lg: 20 };

export function Stars({ value, size = 'sm' }: { value: number; size?: keyof typeof px }) {
  const s = px[size];
  return (
    <span className="inline-flex" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, value - i));
        return (
          <span key={i} className="relative inline-block" style={{ width: s, height: s }}>
            <Star className="absolute inset-0 text-line-strong" style={{ width: s, height: s }} strokeWidth={1.5} />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star className="fill-rating text-rating" style={{ width: s, height: s }} strokeWidth={1.5} />
            </span>
          </span>
        );
      })}
    </span>
  );
}

export interface RatingStarsProps {
  value: number;
  count?: number;
  size?: keyof typeof px;
  showValue?: boolean;
  countHref?: string;
  className?: string;
  hideWhenEmpty?: boolean;
}

export function RatingStars({ value, count, size = 'sm', showValue = true, countHref, className }: RatingStarsProps) {
  if (count === 0) return <p className={cn('text-xs text-fg-muted', className)}>No reviews yet</p>;
  const v = Math.round(value * 10) / 10;
  const label = `Rated ${v} out of 5${count !== undefined ? `, ${formatNumber(count)} reviews` : ''}`;
  const countEl =
    count !== undefined ? (
      countHref ? (
        <a href={countHref} className="text-fg-muted underline-offset-4 hover:text-fg hover:underline">
          ({formatNumber(count)})
        </a>
      ) : (
        <span className="text-fg-muted">({formatNumber(count)})</span>
      )
    ) : null;
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs', size === 'lg' && 'text-sm', className)}>
      <span role="img" aria-label={label} className="inline-flex items-center gap-1.5">
        <Stars value={v} size={size} />
        {showValue ? (
          <span className="font-medium text-fg" aria-hidden="true">
            {v.toFixed(1)}
          </span>
        ) : null}
      </span>
      <span aria-hidden={countHref ? undefined : true}>{countEl}</span>
    </span>
  );
}

const LABELS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

/** Star rating input: radio group, arrow keys change value, 44px targets. */
export function RatingInput({
  value,
  onChange,
  error,
  label = 'Your rating',
}: {
  value: number;
  onChange: (v: number) => void;
  error?: string;
  label?: string;
}) {
  const [hover, setHover] = useState(0);
  const name = useId();
  const shown = hover || value;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(5, (value || 0) + 1));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Math.max(1, (value || 1) - 1));
    }
  };
  return (
    <fieldset aria-describedby={error ? `${name}-err` : undefined}>
      <legend className="text-sm font-medium text-fg">
        {label} <span aria-hidden="true" className="text-danger-text">*</span>
      </legend>
      <div className="mt-1 flex items-center" onMouseLeave={() => setHover(0)} onKeyDown={onKey}>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="relative flex size-11 cursor-pointer items-center justify-center" onMouseEnter={() => setHover(n)}>
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              className="peer absolute inset-0 cursor-pointer opacity-0"
              aria-label={`${n} star${n > 1 ? 's' : ''} – ${LABELS[n - 1]}`}
            />
            <Star
              className={cn('size-7 rounded-sm peer-focus-visible:ring-2 peer-focus-visible:ring-ring', n <= shown ? 'fill-rating text-rating' : 'text-line-strong')}
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </label>
        ))}
        <span className="ml-2 text-sm text-fg-muted" aria-live="polite">
          {shown ? LABELS[shown - 1] : ''}
        </span>
      </div>
      {error ? (
        <p id={`${name}-err`} className="text-xs text-danger-text">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
