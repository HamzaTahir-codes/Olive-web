import type { MetadataRoute } from 'next';
import { serverFetchSafe, unwrapList } from '@/lib/api/server';
import type { Category, Paginated, ProductCardData, VendorPublic } from '@/lib/api/types';
import { SITE_URL } from '@/lib/utils';

export const revalidate = 3600;

function flatten(nodes: Category[]): Category[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children ?? [])]);
}

/** Degrades to static routes when the API is unreachable (e.g. at build time). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const statics: MetadataRoute.Sitemap = ['', '/shop', '/growers', '/sell'].map((p) => ({
    url: `${SITE_URL}${p}`,
    lastModified: now,
    changeFrequency: 'daily',
    priority: p === '' ? 1 : 0.7,
  }));
  const opts = { revalidate: 3600, timeoutMs: 5000 };
  const cats = flatten(unwrapList(await serverFetchSafe<Category[] | { data: Category[] }>('/categories', [], opts)));
  const products: ProductCardData[] = [];
  for (let page = 1; page <= 20; page++) {
    const r = await serverFetchSafe<Paginated<ProductCardData> | null>(`/products?sort=newest&limit=100&page=${page}`, null, opts);
    if (!r) break;
    products.push(...r.data);
    if (page >= r.meta.totalPages) break;
  }
  const vendors = await serverFetchSafe<Paginated<VendorPublic> | null>('/vendors?limit=100', null, opts);
  return [
    ...statics,
    ...cats.map((c) => ({ url: `${SITE_URL}/categories/${c.slug}`, lastModified: now, changeFrequency: 'daily' as const, priority: 0.8 })),
    ...products.map((p) => ({ url: `${SITE_URL}/products/${p.slug}`, lastModified: p.createdAt ? new Date(p.createdAt) : now, changeFrequency: 'weekly' as const, priority: 0.6 })),
    ...(vendors?.data ?? []).map((v) => ({ url: `${SITE_URL}/store/${v.slug}`, lastModified: now, changeFrequency: 'weekly' as const, priority: 0.5 })),
  ];
}
