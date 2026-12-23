import type { Metadata } from 'next';
import Link from 'next/link';
import { VendorCard } from '@/components/catalog/vendor-card';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { getVendors } from '@/lib/api/server';
import { Sprout } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Meet the growers',
  description: 'Independent olive growers, millers and makers selling on Olivia Market.',
  alternates: { canonical: '/growers' },
};

type Props = { searchParams: Promise<{ page?: string }> };

export default async function GrowersPage({ searchParams }: Props) {
  const page = Math.max(1, parseInt((await searchParams).page ?? '1', 10) || 1);
  const { result, ok } = await getVendors({ page, limit: 24 });
  return (
    <div className="mx-auto max-w-content px-4 py-6 md:px-6 lg:px-8 lg:py-8">
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Growers' }]} />
      <h1 className="mt-2 text-display-md font-medium">Meet the growers</h1>
      <p className="mt-2 max-w-prose text-fg-muted">Family groves, cooperative mills and small makers — every product on Olivia Market comes from one of them.</p>
      {result.data.length ? (
        <>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {result.data.map((v) => (
              <VendorCard key={v.id} vendor={v} />
            ))}
          </div>
          <Pagination
            className="mt-10"
            page={result.meta.page}
            totalPages={result.meta.totalPages}
            total={result.meta.total}
            limit={result.meta.limit}
            hrefFor={(p) => (p > 1 ? `/growers?page=${p}` : '/growers')}
          />
        </>
      ) : (
        <EmptyState
          icon={Sprout}
          title={ok ? 'No growers yet' : "Couldn't load growers"}
          description={ok ? 'Our first growers are setting up their stores.' : 'Please try again in a moment.'}
          action={
            <Button asChild>
              <Link href="/sell">Sell with us</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
