import type { Metadata } from 'next';
import { ListingPage } from '@/components/catalog/listing-page';
import { getCategories } from '@/lib/api/server';
import { parseListingQuery } from '@/lib/listing';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { q } = parseListingQuery(await searchParams);
  return { title: q ? `Results for “${q}”` : 'Search', robots: { index: false, follow: true } };
}

export default async function SearchPage({ searchParams }: Props) {
  const query = parseListingQuery(await searchParams);
  const categories = (await getCategories()) ?? [];
  return (
    <ListingPage
      pathname="/search"
      query={query}
      title={query.q ? `Results for “${query.q}”` : 'Search products'}
      crumbs={[{ label: 'Home', href: '/' }, { label: 'Search' }]}
      categories={categories}
      emptyKind="search"
    />
  );
}
