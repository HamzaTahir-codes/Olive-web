import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export const badgeVariants = cva('inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-medium whitespace-nowrap', {
  variants: {
    variant: {
      neutral: 'bg-surface-sunken text-fg-muted',
      primary: 'bg-primary-subtle text-primary-subtle-fg',
      accent: 'bg-accent-subtle text-accent-subtle-fg',
      sale: 'bg-sale text-sale-fg',
      success: 'bg-success-subtle text-success-text',
      warning: 'bg-warning-subtle text-warning-text',
      danger: 'bg-danger-subtle text-danger-text',
      info: 'bg-info-subtle text-info-text',
    },
    uppercase: { true: 'text-2xs uppercase tracking-wider font-semibold', false: '' },
  },
  defaultVariants: { variant: 'neutral', uppercase: false },
});

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, uppercase, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, uppercase }), className)} {...props} />;
}

/** Badge driven by the status maps in lib/status.ts */
export function StatusBadge({ entry, className }: { entry?: { variant: BadgeProps['variant']; label: string }; className?: string }) {
  if (!entry) return null;
  return (
    <Badge variant={entry.variant} className={className}>
      {entry.label}
    </Badge>
  );
}

export function CountBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-pill bg-accent px-1 text-2xs font-bold text-accent-fg tabular-nums',
        className,
      )}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}
