import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  secondary,
  className,
  headingLevel = 'h2',
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  secondary?: ReactNode;
  className?: string;
  headingLevel?: 'h2' | 'h3';
}) {
  const H = headingLevel;
  return (
    <div className={cn('mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-12 text-center', className)}>
      {Icon ? (
        <span className="flex size-16 items-center justify-center rounded-pill bg-primary-subtle text-primary-subtle-fg">
          <Icon className="size-8" aria-hidden="true" />
        </span>
      ) : null}
      <H className="font-sans text-lg font-semibold text-fg">{title}</H>
      {description ? <p className="text-sm text-fg-muted">{description}</p> : null}
      {action || secondary ? (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
          {action}
          {secondary}
        </div>
      ) : null}
    </div>
  );
}
