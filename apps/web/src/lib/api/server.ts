import 'server-only';
import { apiBaseUrl } from './config';
import type {
  Category,
  Paginated,
  ProductCardData,
  ProductDetail,
  ProductListParams,
  ReviewsResponse,
  VendorPublic,
} from './types';

export class ServerFetchError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

interface ServerFetchOpts {
  revalidate?: number | false;
  tags?: string[];
  timeoutMs?: number;
}

function qs(params: Record<string, unknown>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

/**
 * Public, cacheable server fetch (RSC / ISR). Throws ServerFetchError — callers decide
 * whether to degrade (empty state) or surface (error boundary / notFound).
 */
export async function serverFetch<T>(path: string, opts: ServerFetchOpts = {}): Promise<T> {
  const { revalidate = 60, tags, timeoutMs = 8000 } = opts;
  let res: Response;
  try {
    res = await fetch(`${apiBaseUrl()}${path}`, {
      headers: { Accept: 'application/json' },
      next: { revalidate, tags },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new ServerFetchError(0, `API unreachable: ${(e as Error)?.message ?? 'network error'}`);
  }
  if (!res.ok) throw new ServerFetchError(res.status, `API ${res.status} for ${path}`);
  return (await res.json()) as T;
}

/** Like serverFetch but resolves to `fallback` on any failure (graceful degradation, e.g. at build time). */
export async function serverFetchSafe<T>(path: string, fallback: T, opts?: ServerFetchOpts): Promise<T> {
  try {
    return await serverFetch<T>(path, opts);
  } catch {
    return fallback;
  }
}

const emptyPage = <T,>(limit = 24): Paginated<T> => ({ data: [], meta: { page: 1, limit, total: 0, totalPages: 1 } });

export function unwrapList<T>(v: T[] | { data: T[] } | null | undefined): T[] {
  if (!v) return [];
  return Array.isArray(v) ? v : Array.isArray(v.data) ? v.data : [];
}

export async function getCategories(): Promise<Category[] | null> {
  try {
    const res = await serverFetch<Category[] | { data: Category[] }>('/categories', { revalidate: 300, tags: ['categories'] });
    return unwrapList(res);
  } catch {
    return null;
  }
}

export async function getProducts(
  params: ProductListParams,
  revalidate = 120,
): Promise<{ result: Paginated<ProductCardData>; ok: boolean }> {
  try {
    const result = await serverFetch<Paginated<ProductCardData>>(`/products${qs({ ...params })}`, {
      revalidate,
      tags: ['products'],
    });
    return { result: { data: result.data ?? [], meta: result.meta ?? emptyPage(params.limit).meta }, ok: true };
  } catch {
    return { result: emptyPage(params.limit), ok: false };
  }
}

/** Returns null on 404; throws on other failures so the error boundary renders (and ISR doesn't cache it). */
export async function getProduct(slug: string): Promise<ProductDetail | null> {
  try {
    return await serverFetch<ProductDetail>(`/products/${encodeURIComponent(slug)}`, {
      revalidate: 300,
      tags: ['products', `product:${slug}`],
    });
  } catch (e) {
    if (e instanceof ServerFetchError && e.status === 404) return null;
    throw e;
  }
}

export async function getProductReviews(slug: string, page = 1): Promise<ReviewsResponse | null> {
  return serverFetchSafe<ReviewsResponse | null>(`/products/${encodeURIComponent(slug)}/reviews${qs({ page })}`, null, {
    revalidate: 120,
    tags: [`reviews:${slug}`],
  });
}

export async function getVendors(params: { page?: number; limit?: number } = {}) {
  try {
    const r = await serverFetch<Paginated<VendorPublic> | VendorPublic[]>(`/vendors${qs(params)}`, {
      revalidate: 300,
      tags: ['vendors'],
    });
    if (Array.isArray(r)) return { result: { data: r, meta: { page: 1, limit: r.length, total: r.length, totalPages: 1 } }, ok: true };
    return { result: r, ok: true };
  } catch {
    return { result: emptyPage<VendorPublic>(params.limit), ok: false };
  }
}

export async function getVendor(slug: string): Promise<VendorPublic | null> {
  try {
    return await serverFetch<VendorPublic>(`/vendors/${encodeURIComponent(slug)}`, {
      revalidate: 300,
      tags: ['vendors', `vendor:${slug}`],
    });
  } catch (e) {
    if (e instanceof ServerFetchError && (e.status === 404 || e.status === 403)) return null;
    throw e;
  }
}

export async function getVendorProducts(slug: string, params: ProductListParams = {}) {
  try {
    const r = await serverFetch<Paginated<ProductCardData>>(
      `/vendors/${encodeURIComponent(slug)}/products${qs({ ...params })}`,
      { revalidate: 300, tags: ['products', `vendor:${slug}`] },
    );
    return { result: r, ok: true };
  } catch {
    return { result: emptyPage<ProductCardData>(params.limit), ok: false };
  }
}

/** Find a category and its ancestry in the tree by slug path. */
export function findCategoryPath(tree: Category[], slug: string): Category[] | null {
  for (const node of tree) {
    if (node.slug === slug) return [node];
    const sub = node.children ? findCategoryPath(node.children, slug) : null;
    if (sub) return [node, ...sub];
  }
  return null;
}
