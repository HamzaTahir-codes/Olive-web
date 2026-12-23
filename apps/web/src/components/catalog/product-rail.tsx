'use client';

import Link from 'next/link';
import { ProductCard } from '@/components/ui/product-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { ProductCardData } from '@/lib/api/types';
import { cn } from '@/lib/utils';

export function RailGrid({ products, priorityCount = 0 }: { products: ProductCardData[]; priorityCount?: number }) {
  return (
    <ul
      className={cn(
        '-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 scrollbar-none',
        'md:mx-0 md:grid md:grid-cols-3 md:gap-x-6 md:gap-y-10 md:overflow-visible md:px-0 lg:grid-cols-4 xl:grid-cols-5',
      )}
    >
      {products.map((p, i) => (
        <li key={p.id} className="w-[42%] shrink-0 snap-start sm:w-[30%] md:w-auto">
          <ProductCard product={p} priority={i < priorityCount} />
        </li>
      ))}
    </ul>
  );
}

/** Home "New harvest" rail with tabs (New · Bestsellers · On sale). Data is server-fetched (ISR). */
export function TabbedRail({ tabs }: { tabs: { value: string; label: string; products: ProductCardData[]; href: string }[] }) {
  const usable = tabs.filter((t) => t.products.length > 0);
  if (!usable.length) return null;
  return (
    <Tabs defaultValue={usable[0]!.value}>
      <TabsList aria-label="Product collections">
        {usable.map((t) => (
          <TabsTrigger key={t.value} value={t.value}>
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {usable.map((t) => (
        <TabsContent key={t.value} value={t.value}>
          <RailGrid products={t.products.slice(0, 10)} />
          <div className="mt-6 text-right">
            <Link href={t.href} className="text-sm font-medium text-link underline underline-offset-4 hover:text-link-hover">
              View all {t.label.toLowerCase()} →
            </Link>
          </div>
        </TabsContent>
      ))}
    </Tabs>
  );
}
