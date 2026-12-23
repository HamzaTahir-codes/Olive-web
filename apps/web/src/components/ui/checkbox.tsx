'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: ReactNode;
  description?: ReactNode;
  indeterminate?: boolean;
}

const box =
  'size-5 shrink-0 appearance-none rounded-sm border border-line-strong bg-surface transition-colors checked:border-primary checked:bg-primary indeterminate:border-primary indeterminate:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 cursor-pointer';

/** Native checkbox (keyboard/space, forms, labels for free); the whole row is the 44px hit area. */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, className, indeterminate, ...props },
  ref,
) {
  const inner = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => inner.current as HTMLInputElement);
  useEffect(() => {
    if (inner.current) inner.current.indeterminate = !!indeterminate;
  }, [indeterminate]);
  const input = (
    <span className="relative inline-flex">
      <input ref={inner} type="checkbox" className={cn(box, 'peer')} {...props} />
      <svg
        className="pointer-events-none absolute inset-0 m-auto size-3.5 text-primary-fg opacity-0 peer-checked:opacity-100"
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
      >
        <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="pointer-events-none absolute inset-x-1 top-1/2 h-0.5 -translate-y-1/2 bg-primary-fg opacity-0 peer-indeterminate:opacity-100" aria-hidden="true" />
    </span>
  );
  if (!label) return <span className={className}>{input}</span>;
  return (
    <label className={cn('flex min-h-touch cursor-pointer items-center gap-3 text-sm text-fg', className)}>
      {input}
      <span>
        {label}
        {description ? <span className="block text-xs text-fg-muted">{description}</span> : null}
      </span>
    </label>
  );
});

export interface RadioProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  description?: ReactNode;
}

export const Radio = forwardRef<HTMLInputElement, RadioProps>(function Radio({ label, description, className, ...props }, ref) {
  return (
    <label className={cn('flex min-h-touch cursor-pointer items-center gap-3 text-sm text-fg', className)}>
      <input
        ref={ref}
        type="radio"
        className="size-5 shrink-0 cursor-pointer appearance-none rounded-pill border border-line-strong bg-surface transition-colors checked:border-[6px] checked:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        {...props}
      />
      <span>
        {label}
        {description ? <span className="block text-xs text-fg-muted">{description}</span> : null}
      </span>
    </label>
  );
});

/** Radio card (shipping method, saved address). Input fills the card invisibly so the card is the hit area. */
export const RadioCard = forwardRef<HTMLInputElement, RadioProps>(function RadioCard({ label, description, className, ...props }, ref) {
  return (
    <label
      className={cn(
        'relative flex cursor-pointer gap-3 rounded-lg border border-line bg-surface p-4 transition-colors has-[:checked]:border-primary has-[:checked]:bg-primary-subtle/40 has-[:checked]:ring-1 has-[:checked]:ring-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
        className,
      )}
    >
      <input
        ref={ref}
        type="radio"
        className="mt-0.5 size-5 shrink-0 appearance-none rounded-pill border border-line-strong bg-surface checked:border-[6px] checked:border-primary focus-visible:outline-none"
        {...props}
      />
      <span className="min-w-0 flex-1 text-sm">
        <span className="block font-medium text-fg">{label}</span>
        {description ? <span className="mt-0.5 block text-fg-muted">{description}</span> : null}
      </span>
    </label>
  );
});

export function Switch({
  checked,
  onCheckedChange,
  label,
  disabled,
  id,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  label: ReactNode;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <label className="flex min-h-touch cursor-pointer items-center justify-between gap-4 text-sm text-fg">
      <span>{label}</span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-pill transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50',
          checked ? 'bg-primary' : 'bg-line-strong',
        )}
      >
        <span
          className={cn(
            'absolute left-0.5 top-0.5 size-5 rounded-pill bg-surface shadow-sm transition-transform',
            checked && 'translate-x-5',
          )}
        />
      </button>
    </label>
  );
}
