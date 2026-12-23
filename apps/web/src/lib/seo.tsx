import type { ProductDetail } from '@/lib/api/types';
import { SITE_URL } from '@/lib/utils';

export function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      // Escape "<" so JSON can't break out of the script element.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: `${SITE_URL}${it.path}` })),
  };
}

export function productLd(p: ProductDetail) {
  const prices = p.variants.map((v) => v.priceCents);
  const low = prices.length ? Math.min(...prices) : p.priceCents;
  const high = prices.length ? Math.max(...prices) : p.priceCents;
  const inStock = p.variants.some((v) => v.stock > 0);
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.title,
    description: p.description?.slice(0, 5000),
    image: p.images.map((i) => i.url),
    sku: p.variants[0]?.sku,
    brand: { '@type': 'Brand', name: p.vendor.name },
    category: p.category?.name,
    countryOfOrigin: p.origin ?? undefined,
    url: `${SITE_URL}/products/${p.slug}`,
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'USD',
      lowPrice: (low / 100).toFixed(2),
      highPrice: (high / 100).toFixed(2),
      offerCount: p.variants.length,
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      seller: { '@type': 'Organization', name: p.vendor.name },
    },
    ...(p.ratingCount > 0
      ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.ratingAvg, reviewCount: p.ratingCount, bestRating: 5, worstRating: 1 } }
      : {}),
  };
}
