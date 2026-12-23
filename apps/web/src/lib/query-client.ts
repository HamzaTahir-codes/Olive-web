import { QueryClient, isServer } from '@tanstack/react-query';
import { isApiError } from '@/lib/api/client';

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        // GETs retry 2x with backoff + jitter; never retry 4xx (PERFORMANCE_UX §8).
        retry: (count, err) => {
          if (isApiError(err) && err.status >= 400 && err.status < 500) return false;
          return count < 2;
        },
        retryDelay: (attempt) => [500, 1500][attempt] ?? 1500 + Math.random() * 300,
      },
      mutations: { retry: false },
    },
  });
}

let browserClient: QueryClient | undefined;

export function getQueryClient() {
  if (isServer) return makeQueryClient();
  if (!browserClient) browserClient = makeQueryClient();
  return browserClient;
}

export const qk = {
  cart: ['cart'] as const,
  me: ['me'] as const,
  categories: ['categories'] as const,
  product: (slug: string) => ['product', slug] as const,
  reviews: (slug: string, page: number) => ['reviews', slug, page] as const,
  wishlist: ['wishlist'] as const,
  addresses: ['addresses'] as const,
  orders: (params: object) => ['orders', params] as const,
  order: (id: string) => ['order', id] as const,
  notifications: ['notifications'] as const,
  vendorMe: ['vendor', 'me'] as const,
};
