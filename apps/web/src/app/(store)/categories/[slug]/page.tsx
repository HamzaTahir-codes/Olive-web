import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ListingPage } from '@/components/catalog/listing-page';
import { findCategoryPath, getCategories } from '@/lib/api/server';
import { parseListingQuery } from '@/lib/listing';
import { JsonLd, breadcrumbLd } from '@/lib/seo';

export const revalidate = 120;

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const prettify = (slug: string) => slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const tree = await getCategories();
  const path = tree ? findCategoryPath(tree, slug) : null;
  const name = path?.at(-1)?.name ?? prettify(slug);
  return {
    title: name,
    description: `Shop ${name.toLowerCase()} from independent olive growers on Olivia Market.`,
    alternates: { canonical: `/categories/${slug}` },
    openGraph: { title: `${name} · Olivia Market`, images: path?.at(-1)?.imageUrl ? [path.at(-1)!.imageUrl!] : undefined },
  };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const tree = await getCategories();
  const path = tree ? findCategoryPath(tree, slug) : null;
  // If the catalog API is unreachable we still render the listing (it shows a retry state) rather than 404.
  if (tree && tree.length > 0 && !path) notFound();
  const current = path?.at(-1);
  const name = current?.name ?? prettify(slug);
  const crumbs = [
    { label: 'Home', href: '/' },
    ...(path ?? []).slice(0, -1).map((c) => ({ label: c.name, href: `/categories/${c.slug}` })),
    { label: name },
  ];
  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: 'Home', path: '/' },
          ...(path ?? [{ name, slug }]).map((c) => ({ name: c.name, path: `/categories/${c.slug}` })),
        ])}
      />
      <ListingPage
        pathname={`/categories/${slug}`}
        query={parseListingQuery(sp)}
        title={name}
        intro={null}
        crumbs={crumbs}
        categories={tree ?? []}
        fixedCategory={slug}
        subcategories={current?.children}
        emptyKind="category"
      />
    </>
  );
}
