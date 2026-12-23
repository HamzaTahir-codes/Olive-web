import { ChevronDown, ChevronUp, ChevronsUpDown } from 'lucide-react';
import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export function Table({ className, children, caption, ...props }: HTMLAttributes<HTMLTableElement> & { caption?: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <div className="overflow-x-auto">
        <table className={cn('w-full text-sm', className)} {...props}>
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          {children}
        </table>
      </div>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return <thead className="bg-surface-sunken">{children}</thead>;
}

export function Th({ className, numeric, sort, onSort, children, ...props }: ThHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean; sort?: 'ascending' | 'descending' | 'none'; onSort?: () => void }) {
  const Icon = sort === 'ascending' ? ChevronUp : sort === 'descending' ? ChevronDown : ChevronsUpDown;
  return (
    <th
      scope="col"
      aria-sort={sort}
      className={cn('sticky top-0 z-raised h-10 px-4 text-left text-xs font-semibold uppercase tracking-wide text-fg-muted whitespace-nowrap', numeric && 'text-right', className)}
      {...props}
    >
      {onSort ? (
        <button type="button" onClick={onSort} className="inline-flex items-center gap-1 uppercase hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {children}
          <Icon className="size-3.5" aria-hidden="true" />
        </button>
      ) : (
        children
      )}
    </th>
  );
}

export function Tr({ className, selected, ...props }: HTMLAttributes<HTMLTableRowElement> & { selected?: boolean }) {
  return <tr className={cn('border-t border-line hover:bg-surface-sunken/60', selected && 'bg-primary-subtle/50', className)} {...props} />;
}

export function Td({ className, numeric, compact, ...props }: TdHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean; compact?: boolean }) {
  return <td className={cn('px-4 align-middle', compact ? 'h-10' : 'h-14', numeric && 'text-right tabular-nums', className)} {...props} />;
}

export function TableEmpty({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-4">
        {children}
      </td>
    </tr>
  );
}
