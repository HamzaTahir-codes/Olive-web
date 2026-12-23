import type { Metadata } from 'next';
import { ListingPage } from '@/components/catalog/listing-page';
import { getCategories } from '@/lib/api/server';
import { parseListingQuery } from '@/lib/listing';

export const revalidate = 120;

export const metadata: Metadata = {
  title: 'Shop all olives, oils & olive goods',
  description: 'Browse extra virgin olive oil, table olives, tapenades, olive wood and gifts from independent growers.',
  alternates: { canonical: '/shop' },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ShopPage({ searchParams }: Props) {
  const query = parseListingQuery(await searchParams);
  const categories = (await getCategories()) ?? [];
  return (
    <ListingPage
      pathname="/shop"
      query={query}
      title="Shop all products"
      intro="Everything our growers make — from harvest-dated oils to hand-carved olive wood."
      crumbs={[{ label: 'Home', href: '/' }, { label: 'Shop' }]}
      categories={categories}
      emptyKind="all"
    />
  );
}
