import { PackageSearch, SearchX } from 'lucide-react';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { Breadcrumbs, type Crumb } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { ProductCard } from '@/components/ui/product-card';
import { ProductGridSkeleton, productGridClass } from '@/components/ui/skeleton';
import { getProducts, getVendors } from '@/lib/api/server';
import type { Category, ProductListParams } from '@/lib/api/types';
import { type ListingQuery, buildHref, toApiParams } from '@/lib/listing';
import { cn } from '@/lib/utils';
import { ClearFiltersButton, FilterSidebar, ListingProvider, ListingResults, ListingToolbar } from './listing';

function flatten(nodes: Category[]): Category[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children ?? [])]);
}

async function Results({
  pathname,
  query,
  params,
  categories,
  emptyKind,
  allowRelevance,
}: {
  pathname: string;
  query: ListingQuery;
  params: ProductListParams;
  categories: Category[];
  emptyKind: 'search' | 'category' | 'all';
  allowRelevance: boolean;
}) {
  const [{ result, ok }, vendors] = await Promise.all([getProducts(params, 120), getVendors({ limit: 50 })]);
  const flat = flatten(categories);
  const hasFilters = !!(query.origin || query.min || query.max || query.rating || query.vendor || (emptyKind !== 'category' && query.category));
  const vendorRefs = vendors.result.data.map((v) => ({ id: v.id, name: v.name, slug: v.slug }));

  let body: ReactNode;
  if (!ok) {
    body = (
      <EmptyState
        icon={PackageSearch}
        title="Couldn't load products"
        description="Our shelves are taking a moment to load. Please try again."
        action={
          <Button asChild>
            <Link href={buildHref(pathname, query, {})}>Try again</Link>
          </Button>
        }
      />
    );
  } else if (result.data.length === 0) {
    body = hasFilters ? (
      <EmptyState icon={SearchX} title="No products match these filters" description="Try removing a filter or widening the price range." action={<ClearFiltersButton />} />
    ) : emptyKind === 'search' ? (
      <EmptyState
        icon={SearchX}
        title={`No matches for “${query.q ?? ''}”`}
        description="Check the spelling or try a broader term like “kalamata” or “extra virgin”."
        action={
          <Button asChild>
            <Link href="/shop">Clear search</Link>
          </Button>
        }
        secondary={
          <div className="flex flex-wrap justify-center gap-2">
            {categories.slice(0, 4).map((c) => (
              <Link key={c.id} href={`/categories/${c.slug}`} className="inline-flex h-9 items-center rounded-pill border border-line px-3 text-sm hover:bg-surface-sunken">
                {c.name}
              </Link>
            ))}
          </div>
        }
      />
    ) : (
      <EmptyState
        icon={PackageSearch}
        title="Nothing here yet"
        description="Our growers are stocking this shelf. Check back soon."
        action={
          <Button asChild>
            <Link href="/shop">Browse all products</Link>
          </Button>
        }
      />
    );
  } else {
    body = (
      <>
        <ul className={cn(productGridClass, 'xl:grid-cols-4')}>
          {result.data.map((p, i) => (
            <li key={p.id}>
              <ProductCard product={p} priority={i < 4 && result.meta.page === 1} />
            </li>
          ))}
        </ul>
        <Pagination
          className="mt-10"
          page={result.meta.page}
          totalPages={result.meta.totalPages}
          total={result.meta.total}
          limit={result.meta.limit}
          hrefFor={(p) => buildHref(pathname, query, { page: p > 1 ? String(p) : undefined })}
        />
      </>
    );
  }

  return (
    <div className="flex gap-8">
      <FilterSidebar categories={emptyKind === 'category' ? [] : categories} vendors={vendorRefs} />
      <div className="min-w-0 flex-1">
        <ListingToolbar
          total={result.meta.total}
          categories={emptyKind === 'category' ? [] : categories}
          vendors={vendorRefs}
          allowRelevance={allowRelevance}
          categoryNames={Object.fromEntries(flat.map((c) => [c.slug, c.name]))}
        />
        <p className="sr-only" aria-live="polite">
          {result.meta.total} products
        </p>
        <div className="mt-6">
          <ListingResults>{body}</ListingResults>
        </div>
      </div>
    </div>
  );
}

export interface ListingPageProps {
  pathname: string;
  query: ListingQuery;
  title: string;
  intro?: string | null;
  crumbs: Crumb[];
  categories: Category[];
  /** Category fixed by the route (category page). */
  fixedCategory?: string;
  subcategories?: Category[];
  emptyKind: 'search' | 'category' | 'all';
}

export function ListingPage({ pathname, query, title, intro, crumbs, categories, fixedCategory, subcategories, emptyKind }: ListingPageProps) {
  const defaults = fixedCategory ? { category: fixedCategory } : {};
  const params = toApiParams(query, defaults);
  const allowRelevance = !!query.q;
  return (
    <div className="mx-auto max-w-content px-4 py-6 md:px-6 lg:px-8 lg:py-8">
      <Breadcrumbs items={crumbs} />
      <h1 className="mt-2 text-display-md font-medium text-fg">{title}</h1>
      {intro ? <p className="mt-2 max-w-prose text-fg-muted">{intro}</p> : null}
      {subcategories?.length ? (
        <nav aria-label="Subcategories" className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 scrollbar-none">
          <Link href={pathname} aria-current="page" className="inline-flex h-9 shrink-0 items-center rounded-pill border border-primary bg-primary-subtle px-3 text-sm text-primary-subtle-fg">
            All
          </Link>
          {subcategories.map((c) => (
            <Link key={c.id} href={`/categories/${c.slug}`} className="inline-flex h-9 shrink-0 items-center rounded-pill border border-line px-3 text-sm text-fg hover:bg-surface-sunken">
              {c.name}
            </Link>
          ))}
        </nav>
      ) : null}
      <div className="mt-6">
        <ListingProvider query={query} fixed={fixedCategory ? ['category'] : []} defaults={defaults}>
          <Suspense
            fallback={
              <div className="flex gap-8">
                <div className="hidden w-filter shrink-0 lg:block" />
                <ProductGridSkeleton count={8} className="flex-1" />
              </div>
            }
          >
            <Results pathname={pathname} query={query} params={params} categories={categories} emptyKind={emptyKind} allowRelevance={allowRelevance} />
          </Suspense>
        </ListingProvider>
      </div>
    </div>
  );
}
