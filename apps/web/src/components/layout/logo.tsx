import Link from 'next/link';
import { cn } from '@/lib/utils';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden="true">
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <ellipse cx="16" cy="17" rx="7" ry="9" transform="rotate(-20 16 17)" className="fill-olive-300" />
      <path d="M19 6c2 0 4 1 5 3" strokeWidth="2" fill="none" strokeLinecap="round" className="stroke-gold-400" />
    </svg>
  );
}

export function Logo({ className, href = '/' }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn('inline-flex min-h-touch items-center gap-2 rounded-md', className)} aria-label="Olivia Market home">
      <LogoMark />
      <span className="font-display text-xl font-semibold tracking-tight text-fg">
        Olivia <span className="text-fg-muted">Market</span>
      </span>
    </Link>
  );
}
