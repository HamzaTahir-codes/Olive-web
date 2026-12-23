import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const styles = {
  info: { box: 'bg-info-subtle text-info-text border-info/30', Icon: Info },
  success: { box: 'bg-success-subtle text-success-text border-success/30', Icon: CheckCircle2 },
  warning: { box: 'bg-warning-subtle text-warning-text border-warning/30', Icon: AlertTriangle },
  danger: { box: 'bg-danger-subtle text-danger-text border-danger/30', Icon: XCircle },
};

export function Alert({
  variant = 'info',
  title,
  children,
  action,
  className,
  live = false,
}: {
  variant?: keyof typeof styles;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
  /** role="alert" only when it appears dynamically */
  live?: boolean;
}) {
  const { box, Icon } = styles[variant];
  return (
    <div role={live ? 'alert' : undefined} className={cn('flex gap-3 rounded-lg border p-4 text-sm', box, className)}>
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn(title && 'mt-0.5')}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0 self-center">{action}</div> : null}
    </div>
  );
}
