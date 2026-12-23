import { useAuthStore } from '@/lib/auth/store';
import { getCartSessionId } from '@/lib/cart/session';
import { apiBaseUrl } from './config';
import { createApiClient } from './client';

export { ApiError, isApiError, errorMessage } from './client';
export type { RequestOptions } from './client';

/** Browser-side API client: in-memory bearer token + single-flight refresh on 401. */
export const api = createApiClient({
  baseUrl: apiBaseUrl,
  getAccessToken: () => useAuthStore.getState().accessToken,
  onRefreshed: (token, user) => useAuthStore.getState().setSession(token, user ?? null),
  onAuthFailed: () => useAuthStore.getState().clear(),
  getCartSession: getCartSessionId,
});
