export const isServer = typeof window === 'undefined';

const DEFAULT_PUBLIC = '/api/v1';

/**
 * Accept only an absolute http(s) URL or a root-relative path. Anything else (e.g. Git Bash/MSYS
 * rewriting `/api/v1` into `C:/Program Files/Git/api/v1`) falls back to the same-origin default.
 */
export function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  const v = (raw ?? '').trim();
  if (/^https?:\/\//i.test(v) || (v.startsWith('/') && !v.startsWith('//'))) return v.replace(/\/+$/, '');
  return fallback;
}

/** Server: API_INTERNAL_URL (container network). Browser: NEXT_PUBLIC_API_URL (default same-origin /api/v1). */
export function apiBaseUrl(): string {
  if (isServer) return normalizeBaseUrl(process.env.API_INTERNAL_URL, 'http://localhost:4000/api/v1');
  return normalizeBaseUrl(process.env.NEXT_PUBLIC_API_URL, DEFAULT_PUBLIC);
}
