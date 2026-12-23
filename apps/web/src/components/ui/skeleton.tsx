import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn('rounded-md bg-surface-sunken bg-skeleton bg-[length:400px_100%] bg-no-repeat motion-safe:animate-shimmer', className)}
      {...props}
    />
  );
}

export function LoadingRegion({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="space-y-2">
      <Skeleton className="aspect-product w-full rounded-lg" />
      <Skeleton className="h-3 w-2/5" />
      <Skeleton className="h-4 w-[90%]" />
      <Skeleton className="h-3 w-1/3" />
    </div>
  );
}

export const productGridClass = 'grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:gap-x-6 md:gap-y-10';

export function ProductGridSkeleton({ count = 8, className }: { count?: number; className?: string }) {
  return (
    <LoadingRegion label="Loading products…" className={cn(productGridClass, 'lg:grid-cols-4', className)}>
      {Array.from({ length: count }, (_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </LoadingRegion>
  );
}

export function PDPSkeleton() {
  return (
    <LoadingRegion label="Loading product…" className="grid gap-8 md:grid-cols-2 lg:grid-cols-12">
      <Skeleton className="aspect-product w-full rounded-lg lg:col-span-7" />
      <div className="space-y-4 lg:col-span-5">
        <Skeleton className="h-3 w-1/3" />
        <Skeleton className="h-9 w-4/5" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-13 w-full" />
      </div>
    </LoadingRegion>
  );
}

export function CartLineSkeleton() {
  return (
    <div className="flex gap-4 py-4">
      <Skeleton className="size-20 rounded-md" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/3" />
        <Skeleton className="h-9 w-28 rounded-pill" />
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 8, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <LoadingRegion label="Loading…" className="overflow-hidden rounded-lg border border-line bg-surface">
      <div className="h-10 bg-surface-sunken" />
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex h-14 items-center gap-4 border-t border-line px-4">
          {Array.from({ length: cols }, (_, c) => (
            <Skeleton key={c} className={cn('h-4', c === 0 ? 'w-1/3' : 'w-1/6')} />
          ))}
        </div>
      ))}
    </LoadingRegion>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="rounded-lg border border-line bg-surface p-4 md:p-5">
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="mt-2 h-8 w-2/3" />
    </div>
  );
}

export function ChartSkeleton({ className }: { className?: string }) {
  return <Skeleton className={cn('h-72 w-full rounded-lg', className)} />;
}

export function OrderRowSkeleton() {
  return (
    <div className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <Skeleton className="h-4 w-1/2" />
      <div className="flex gap-2">
        <Skeleton className="size-14" />
        <Skeleton className="size-14" />
      </div>
    </div>
  );
}

export function ReviewSkeleton() {
  return (
    <div className="space-y-2 py-4">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-4/5" />
    </div>
  );
}
