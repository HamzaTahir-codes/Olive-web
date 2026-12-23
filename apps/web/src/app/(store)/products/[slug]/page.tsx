import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { RailGrid } from '@/components/catalog/product-rail';
import { BuyBox } from '@/components/product/buy-box';
import { ProductGallery } from '@/components/product/gallery';
import { ProductReviews } from '@/components/product/reviews';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { ProductGridSkeleton, ReviewSkeleton } from '@/components/ui/skeleton';
import { getProduct, getProductReviews, getProducts, serverFetchSafe } from '@/lib/api/server';
import type { Paginated, ProductCardData, ProductDetail } from '@/lib/api/types';
import { formatWeight } from '@/lib/format';
import { JsonLd, breadcrumbLd, productLd } from '@/lib/seo';

export const revalidate = 300;
export const dynamicParams = true;

/** Pre-render the most popular products; [] when the API is unreachable at build time (pages render on demand). */
export async function generateStaticParams() {
  const res = await serverFetchSafe<Paginated<ProductCardData> | null>('/products?sort=rating&limit=50', null, { revalidate: 300, timeoutMs: 5000 });
  return (res?.data ?? []).map((p) => ({ slug: p.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  let p: ProductDetail | null = null;
  try {
    p = await getProduct(slug);
  } catch {
    return { title: 'Product' };
  }
  if (!p) return { title: 'Product not found', robots: { index: false } };
  const description = (p.description || `${p.title} from ${p.vendor.name}`).replace(/\s+/g, ' ').slice(0, 160);
  return {
    title: `${p.title} — ${p.vendor.name}`,
    description,
    alternates: { canonical: `/products/${p.slug}` },
    openGraph: {
      type: 'website',
      title: p.title,
      description,
      images: p.images.slice(0, 4).map((i) => ({ url: i.url, alt: i.alt ?? p!.title })),
    },
  };
}

async function Rails({ product }: { product: ProductDetail }) {
  const [vendor, similar] = await Promise.all([
    getProducts({ vendor: product.vendor.slug, limit: 6, sort: 'rating' }, 300),
    product.category ? getProducts({ category: product.category.slug, limit: 6, sort: 'rating' }, 300) : Promise.resolve(null),
  ]);
  const more = vendor.result.data.filter((p) => p.id !== product.id).slice(0, 5);
  const alike = (similar?.result.data ?? []).filter((p) => p.id !== product.id && !more.some((m) => m.id === p.id)).slice(0, 5);
  return (
    <>
      {more.length ? (
        <section aria-labelledby="more-h" className="mt-16">
          <h2 id="more-h" className="mb-6 text-display-sm font-medium">
            More from {product.vendor.name}
          </h2>
          <RailGrid products={more} />
        </section>
      ) : null}
      {alike.length ? (
        <section aria-labelledby="alike-h" className="mt-16">
          <h2 id="alike-h" className="mb-6 text-display-sm font-medium">
            You may also like
          </h2>
          <RailGrid products={alike} />
        </section>
      ) : null}
    </>
  );
}

async function ReviewsSection({ product }: { product: ProductDetail }) {
  const initial = await getProductReviews(product.slug);
  return <ProductReviews slug={product.slug} initial={initial} ratingAvg={product.ratingAvg} ratingCount={product.ratingCount} />;
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();
  const fetchedAt = Date.now();
  const crumbs = [
    { label: 'Home', href: '/' },
    ...(product.category ? [{ label: product.category.name, href: `/categories/${product.category.slug}` }] : []),
    { label: product.title },
  ];
  const v0 = product.variants[0];

  return (
    <div className="mx-auto max-w-content px-4 py-6 md:px-6 lg:px-8 lg:py-8">
      <JsonLd data={productLd(product)} />
      <JsonLd
        data={breadcrumbLd([
          { name: 'Home', path: '/' },
          ...(product.category ? [{ name: product.category.name, path: `/categories/${product.category.slug}` }] : []),
          { name: product.title, path: `/products/${product.slug}` },
        ])}
      />
      <Breadcrumbs items={crumbs} />
      <div className="mt-4 grid gap-8 md:grid-cols-2 lg:grid-cols-12 lg:gap-12">
        <div className="md:col-span-1 lg:col-span-7">
          <ProductGallery images={product.images} title={product.title} />
        </div>
        <div className="md:col-span-1 lg:col-span-5">
          <div className="lg:sticky lg:top-[calc(theme(spacing.header)+4.25rem)]">
            <BuyBox initial={product} fetchedAt={fetchedAt} />
          </div>
        </div>
      </div>

      <div className="mt-12 grid gap-8 lg:grid-cols-12">
        <section aria-labelledby="desc-h" className="lg:col-span-7">
          <h2 id="desc-h" className="text-display-sm font-medium">
            Description
          </h2>
          <div className="prose-olive mt-4 max-w-prose whitespace-pre-line text-fg">{product.description || 'No description yet.'}</div>
        </section>
        <section aria-labelledby="details-h" className="lg:col-span-5">
          <h2 id="details-h" className="text-display-sm font-medium">
            Details
          </h2>
          <dl className="mt-4 divide-y divide-line rounded-lg border border-line bg-surface text-sm">
            {[
              ['Origin', product.origin ?? '—'],
              ['Grower', product.vendor.name],
              ['Category', product.category?.name ?? '—'],
              ['Weight', formatWeight(v0?.weightGrams)],
              ['SKU', v0?.sku ?? '—'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-3">
                <dt className="text-fg-muted">{k}</dt>
                <dd className="text-right font-medium text-fg">{v}</dd>
              </div>
            ))}
          </dl>
          {product.tags.length ? (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Tags">
              {product.tags.map((t) => (
                <li key={t} className="rounded-pill bg-primary-subtle px-3 py-1 text-xs text-primary-subtle-fg">
                  {t}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      </div>

      <div className="mt-16">
        <Suspense
          fallback={
            <div aria-busy="true">
              <ReviewSkeleton />
              <ReviewSkeleton />
            </div>
          }
        >
          <ReviewsSection product={product} />
        </Suspense>
      </div>

      <Suspense fallback={<ProductGridSkeleton count={4} className="mt-16" />}>
        <Rails product={product} />
      </Suspense>
    </div>
  );
}
