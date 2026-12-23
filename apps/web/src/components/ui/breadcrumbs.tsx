import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export interface Crumb {
  label: string;
  href?: string;
}

export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  const parent = [...items].reverse().find((c, i) => i > 0 && c.href);
  return (
    <nav aria-label="Breadcrumb" className={cn('text-sm text-fg-muted', className)}>
      {parent?.href ? (
        <Link href={parent.href} className="inline-flex min-h-touch items-center gap-1 hover:text-fg md:hidden">
          <ChevronLeft className="size-4" aria-hidden="true" />
          {parent.label}
        </Link>
      ) : null}
      <ol className="hidden flex-wrap items-center gap-1.5 md:flex">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={i} className="flex items-center gap-1.5">
              {last || !c.href ? (
                <span aria-current={last ? 'page' : undefined} className={cn(last && 'max-w-[20ch] truncate font-medium text-fg')}>
                  {c.label}
                </span>
              ) : (
                <Link href={c.href} className="underline-offset-4 hover:text-fg hover:underline">
                  {c.label}
                </Link>
              )}
              {!last ? <ChevronRight className="size-3.5" aria-hidden="true" /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
