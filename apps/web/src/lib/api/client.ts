import type { ApiErrorBody, User } from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  readonly retryAfter?: number;

  constructor(status: number, code: string, message: string, details?: unknown, retryAfter?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfter = retryAfter;
  }

  /** Field errors from a zod VALIDATION_ERROR, when the API provides them. */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    const d = this.details as unknown;
    const list = Array.isArray(d) ? d : Array.isArray((d as { issues?: unknown })?.issues) ? (d as { issues: unknown[] }).issues : null;
    if (list) {
      for (const issue of list as { path?: (string | number)[]; message?: string }[]) {
        const key = issue.path?.join('.');
        if (key && issue.message && !out[key]) out[key] = issue.message;
      }
    } else if (d && typeof d === 'object') {
      const fe = (d as { fieldErrors?: Record<string, string[] | string> }).fieldErrors;
      if (fe) for (const [k, v] of Object.entries(fe)) out[k] = Array.isArray(v) ? (v[0] ?? '') : v;
    }
    return out;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

/** User-facing message with the copy from USER_FLOWS §6.2 for common statuses. */
export function errorMessage(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (isApiError(e)) {
    if (e.status === 429) return "You're going a little fast. Please wait a moment and try again.";
    if (e.status === 0) return "We couldn't reach Olivia Market. Check your connection and try again.";
    if (e.status >= 500) return 'Something went wrong on our side. Please try again in a moment.';
    return e.message || fallback;
  }
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}

type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Query;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Attach the bearer token (default true). */
  auth?: boolean;
  /** Retry once after a refresh on 401 (default true). */
  retryOn401?: boolean;
  /** Send the guest x-cart-session header (default true). */
  cartSession?: boolean;
  /** Next.js fetch cache options (server only). */
  next?: { revalidate?: number | false; tags?: string[] };
  cache?: RequestCache;
}

export interface ApiClientDeps {
  baseUrl: () => string;
  getAccessToken: () => string | null;
  onRefreshed: (accessToken: string, user?: User) => void;
  onAuthFailed: () => void;
  getCartSession?: () => string | null;
  fetchImpl?: typeof fetch;
}

export interface ApiClient {
  request<T>(path: string, opts?: RequestOptions): Promise<T>;
  get<T>(path: string, opts?: Omit<RequestOptions, 'method' | 'body'>): Promise<T>;
  post<T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>): Promise<T>;
  patch<T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>): Promise<T>;
  put<T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>): Promise<T>;
  del<T>(path: string, opts?: Omit<RequestOptions, 'method' | 'body'>): Promise<T>;
  /** Single-flight refresh: concurrent callers share one POST /auth/refresh. */
  refresh(): Promise<string | null>;
}

function buildUrl(base: string, path: string, query?: Query) {
  const url = `${base.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return url;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === '') continue;
    sp.set(k, String(v));
  }
  const qs = sp.toString();
  return qs ? `${url}${url.includes('?') ? '&' : '?'}${qs}` : url;
}

async function parseError(res: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> | null = null;
  try {
    body = (await res.json()) as ApiErrorBody;
  } catch {
    body = null;
  }
  const retryAfterHeader = res.headers.get('retry-after');
  const retryAfter = retryAfterHeader ? Number(retryAfterHeader) : undefined;
  const err = body?.error;
  return new ApiError(
    res.status,
    err?.code ?? `HTTP_${res.status}`,
    err?.message ?? res.statusText ?? 'Request failed',
    err?.details,
    Number.isFinite(retryAfter) ? retryAfter : undefined,
  );
}

export function createApiClient(deps: ApiClientDeps): ApiClient {
  const doFetch = (...args: Parameters<typeof fetch>) => (deps.fetchImpl ?? fetch)(...args);
  let refreshing: Promise<string | null> | null = null;

  async function doRefresh(): Promise<string | null> {
    try {
      const res = await doFetch(buildUrl(deps.baseUrl(), '/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        deps.onAuthFailed();
        return null;
      }
      const data = (await res.json()) as { accessToken: string; user?: User };
      if (!data?.accessToken) {
        deps.onAuthFailed();
        return null;
      }
      deps.onRefreshed(data.accessToken, data.user);
      return data.accessToken;
    } catch {
      // Network failure: don't wipe the session state, just report no token.
      return null;
    }
  }

  function refresh(): Promise<string | null> {
    if (!refreshing) {
      refreshing = doRefresh().finally(() => {
        refreshing = null;
      });
    }
    return refreshing;
  }

  async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
    const { method = 'GET', body, query, signal, auth = true, retryOn401 = true, cartSession = true } = opts;

    const send = async (token: string | null): Promise<Response> => {
      const headers: Record<string, string> = { Accept: 'application/json', ...opts.headers };
      const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
      if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
      if (auth && token) headers.Authorization = `Bearer ${token}`;
      if (cartSession) {
        const sid = deps.getCartSession?.();
        if (sid) headers['x-cart-session'] = sid;
      }
      const init: RequestInit & { next?: RequestOptions['next'] } = {
        method,
        headers,
        signal,
        credentials: 'include',
        body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      };
      if (opts.cache) init.cache = opts.cache;
      if (opts.next) init.next = opts.next;
      try {
        return await doFetch(buildUrl(deps.baseUrl(), path, query), init);
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') throw e;
        throw new ApiError(0, 'NETWORK_ERROR', "We couldn't reach Olivia Market. Check your connection and try again.");
      }
    };

    let token = auth ? deps.getAccessToken() : null;
    let res = await send(token);

    const isAuthEndpoint = path.startsWith('/auth/');
    if (res.status === 401 && auth && retryOn401 && !isAuthEndpoint) {
      token = await refresh();
      if (token) res = await send(token);
    }

    if (!res.ok) throw await parseError(res);
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    if (!text) return undefined as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      return text as unknown as T;
    }
  }

  return {
    request,
    refresh,
    get: (path, opts) => request(path, { ...opts, method: 'GET' }),
    post: (path, body, opts) => request(path, { ...opts, method: 'POST', body }),
    patch: (path, body, opts) => request(path, { ...opts, method: 'PATCH', body }),
    put: (path, body, opts) => request(path, { ...opts, method: 'PUT', body }),
    del: (path, opts) => request(path, { ...opts, method: 'DELETE' }),
  };
}
