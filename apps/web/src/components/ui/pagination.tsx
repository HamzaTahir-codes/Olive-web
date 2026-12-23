import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Page list with ellipses: 1 … 4 5 6 … 52 */
export function pageList(current: number, total: number): (number | 'gap')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: (number | 'gap')[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) out.push('gap');
  for (let i = start; i <= end; i++) out.push(i);
  if (end < total - 1) out.push('gap');
  out.push(total);
  return out;
}

const btn =
  'inline-flex size-11 items-center justify-center rounded-md text-sm font-medium tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

export interface PaginationProps {
  page: number;
  totalPages: number;
  total?: number;
  limit?: number;
  /** Link mode (catalog SEO): builds href for a page. */
  hrefFor?: (page: number) => string;
  /** Button mode (dashboards). */
  onPageChange?: (page: number) => void;
  className?: string;
}

export function Pagination({ page, totalPages, total, limit, hrefFor, onPageChange, className }: PaginationProps) {
  if (totalPages <= 1 && total === undefined) return null;
  const Item = ({ p, children, label, current }: { p: number; children: React.ReactNode; label?: string; current?: boolean }) => {
    const cls = cn(btn, current ? 'bg-primary text-primary-fg' : 'text-fg hover:bg-fg/5');
    if (hrefFor)
      return (
        <Link href={hrefFor(p)} aria-label={label} aria-current={current ? 'page' : undefined} className={cls} scroll>
          {children}
        </Link>
      );
    return (
      <button type="button" aria-label={label} aria-current={current ? 'page' : undefined} onClick={() => onPageChange?.(p)} className={cls}>
        {children}
      </button>
    );
  };
  const from = total !== undefined && limit ? (page - 1) * limit + 1 : undefined;
  const to = total !== undefined && limit ? Math.min(page * limit, total) : undefined;
  return (
    <div className={cn('flex flex-col items-center justify-between gap-3 sm:flex-row', className)}>
      {total !== undefined && from !== undefined ? (
        <p className="text-sm text-fg-muted">
          {total === 0 ? 'No results' : `Showing ${formatNumber(from)}–${formatNumber(to)} of ${formatNumber(total)}`}
        </p>
      ) : (
        <span />
      )}
      {totalPages > 1 ? (
        <nav aria-label="Pagination">
          <ul className="flex items-center gap-1">
            <li>
              {page > 1 ? (
                <Item p={page - 1} label="Previous page">
                  <ChevronLeft className="size-5" aria-hidden="true" />
                </Item>
              ) : (
                <span className={cn(btn, 'text-fg-subtle')} aria-hidden="true">
                  <ChevronLeft className="size-5" />
                </span>
              )}
            </li>
            <li className="px-2 text-sm text-fg-muted sm:hidden">
              Page {page} of {totalPages}
            </li>
            {pageList(page, totalPages).map((p, i) => (
              <li key={i} className="hidden sm:block">
                {p === 'gap' ? (
                  <span className="px-1 text-fg-muted" aria-hidden="true">
                    …
                  </span>
                ) : (
                  <Item p={p} current={p === page} label={`Page ${p}`}>
                    {p}
                  </Item>
                )}
              </li>
            ))}
            <li>
              {page < totalPages ? (
                <Item p={page + 1} label="Next page">
                  <ChevronRight className="size-5" aria-hidden="true" />
                </Item>
              ) : (
                <span className={cn(btn, 'text-fg-subtle')} aria-hidden="true">
                  <ChevronRight className="size-5" />
                </span>
              )}
            </li>
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
