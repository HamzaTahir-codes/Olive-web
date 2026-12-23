import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-lg border border-line bg-surface p-4 shadow-sm md:p-6', className)} {...props} />;
}

export function CardHeader({
  title,
  description,
  action,
  className,
  as: Heading = 'h2',
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  as?: 'h2' | 'h3';
}) {
  return (
    <div className={cn('mb-4 flex items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        <Heading className="font-sans text-lg font-semibold text-fg">{title}</Heading>
        {description ? <p className="mt-0.5 text-sm text-fg-muted">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mt-4 border-t border-line pt-4', className)} {...props} />;
}

export function StatCard({
  label,
  value,
  delta,
  deltaLabel,
  tone,
  href,
}: {
  label: string;
  value: ReactNode;
  delta?: number | null;
  deltaLabel?: string;
  tone?: 'warning';
  href?: string;
}) {
  const up = (delta ?? 0) >= 0;
  const body = (
    <>
      <p className="text-sm text-fg-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums text-fg">{value}</p>
      {delta !== undefined && delta !== null ? (
        <p className={cn('mt-1 text-xs font-medium', up ? 'text-success-text' : 'text-danger-text')}>
          <span aria-hidden="true">{up ? '▲' : '▼'}</span> {up ? '+' : ''}
          {delta}% {deltaLabel ?? 'vs previous period'}
        </p>
      ) : null}
    </>
  );
  const cls = cn('block rounded-lg border border-line bg-surface p-4 shadow-sm md:p-5', tone === 'warning' && 'border-warning/40 bg-warning-subtle/40');
  return href ? (
    <a href={href} className={cn(cls, 'transition hover:shadow-md')}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}
