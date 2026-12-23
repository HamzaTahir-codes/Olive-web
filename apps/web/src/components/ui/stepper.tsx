import { Check, Clock } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export type StepState = 'complete' | 'current' | 'upcoming' | 'error' | 'waiting';
export interface Step {
  label: string;
  state: StepState;
  href?: string;
}

const circle: Record<StepState, string> = {
  complete: 'bg-primary text-primary-fg',
  current: 'border-2 border-primary text-primary bg-surface',
  upcoming: 'border border-line-strong text-fg-muted bg-surface',
  error: 'bg-danger text-danger-fg',
  waiting: 'bg-warning-subtle text-warning-text',
};

export function Stepper({ steps, label = 'Progress', className }: { steps: Step[]; label?: string; className?: string }) {
  const currentIdx = Math.max(0, steps.findIndex((s) => s.state === 'current' || s.state === 'waiting' || s.state === 'error'));
  const current = steps[currentIdx];
  return (
    <nav aria-label={label} className={className}>
      <div className="md:hidden">
        <p className="text-sm font-medium text-fg">
          Step {currentIdx + 1} of {steps.length} · {current?.label}
        </p>
        <div className="mt-2 h-1 rounded-pill bg-line">
          <div className="h-1 rounded-pill bg-primary transition-all" style={{ width: `${((currentIdx + 1) / steps.length) * 100}%` }} />
        </div>
      </div>
      <ol className="hidden items-center gap-3 md:flex">
        {steps.map((s, i) => {
          const inner = (
            <>
              <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-pill text-sm font-semibold', circle[s.state])}>
                {s.state === 'complete' ? (
                  <Check className="size-4" aria-hidden="true" />
                ) : s.state === 'waiting' ? (
                  <Clock className="size-4" aria-hidden="true" />
                ) : s.state === 'error' ? (
                  '!'
                ) : (
                  i + 1
                )}
              </span>
              <span className={cn('text-sm font-medium', s.state === 'upcoming' ? 'text-fg-muted' : 'text-fg')}>
                {s.label}
                {s.state === 'complete' ? <span className="sr-only"> (completed)</span> : null}
              </span>
            </>
          );
          return (
            <li key={s.label} className="flex flex-1 items-center gap-3 last:flex-none" aria-current={s.state === 'current' ? 'step' : undefined}>
              {s.state === 'complete' && s.href ? (
                <Link href={s.href} className="flex items-center gap-2 rounded-md hover:underline">
                  {inner}
                </Link>
              ) : (
                <span className="flex items-center gap-2">{inner}</span>
              )}
              {i < steps.length - 1 ? <span className={cn('h-px flex-1', s.state === 'complete' ? 'bg-primary' : 'bg-line')} aria-hidden="true" /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
