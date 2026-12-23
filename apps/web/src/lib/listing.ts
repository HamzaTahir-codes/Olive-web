import type { ProductListParams, SortOption } from '@/lib/api/types';
import { dollarsToCents } from '@/lib/format';

/** URL search params used by listing pages (prices in dollars for readable, shareable URLs). */
export interface ListingQuery {
  q?: string;
  category?: string;
  vendor?: string;
  origin?: string;
  min?: string;
  max?: string;
  rating?: string;
  sort?: SortOption;
  page?: string;
}

export const LISTING_KEYS = ['q', 'category', 'vendor', 'origin', 'min', 'max', 'rating', 'sort', 'page'] as const;
export const PAGE_SIZE = 24;

const SORTS: SortOption[] = ['relevance', 'price_asc', 'price_desc', 'newest', 'rating'];

export function parseListingQuery(sp: Record<string, string | string[] | undefined>): ListingQuery {
  const get = (k: string) => {
    const v = sp[k];
    const s = Array.isArray(v) ? v[0] : v;
    return s && s.trim() ? s.trim().slice(0, 100) : undefined;
  };
  const sort = get('sort') as SortOption | undefined;
  return {
    q: get('q'),
    category: get('category'),
    vendor: get('vendor'),
    origin: get('origin'),
    min: get('min'),
    max: get('max'),
    rating: get('rating'),
    sort: sort && SORTS.includes(sort) ? sort : undefined,
    page: get('page'),
  };
}

/** Converts URL state → API params (`minPrice`/`maxPrice` in cents, per the API's zod schema). */
export function toApiParams(q: ListingQuery, defaults: Partial<ProductListParams> = {}): ProductListParams {
  const page = Math.max(1, Math.min(1000, parseInt(q.page ?? '1', 10) || 1));
  const rating = q.rating ? Number(q.rating) : undefined;
  return {
    ...defaults,
    q: q.q ?? defaults.q,
    category: q.category ?? defaults.category,
    vendor: q.vendor ?? defaults.vendor,
    origin: q.origin,
    minPrice: dollarsToCents(q.min ?? null) ?? undefined,
    maxPrice: dollarsToCents(q.max ?? null) ?? undefined,
    rating: rating && rating > 0 && rating <= 5 ? rating : undefined,
    sort: q.sort ?? defaults.sort ?? (q.q ? 'relevance' : 'newest'),
    page,
    limit: PAGE_SIZE,
  };
}

export function buildHref(pathname: string, q: ListingQuery, patch: Partial<ListingQuery>): string {
  const merged: Record<string, string | undefined> = { ...q, ...patch };
  const sp = new URLSearchParams();
  for (const k of LISTING_KEYS) {
    const v = merged[k];
    if (v) sp.set(k, v);
  }
  const s = sp.toString();
  return s ? `${pathname}?${s}` : pathname;
}

export const SORT_LABELS: Record<SortOption, string> = {
  relevance: 'Relevance',
  newest: 'Newest',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
  rating: 'Top rated',
};

export function activeFilterCount(q: ListingQuery, fixed: (keyof ListingQuery)[] = []): number {
  return (['category', 'vendor', 'origin', 'rating'] as const).filter((k) => q[k] && !fixed.includes(k)).length + (q.min || q.max ? 1 : 0);
}
