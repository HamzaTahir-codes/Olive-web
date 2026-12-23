import { vi } from 'vitest';
import { ApiError, createApiClient } from './client';

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function setup(initialToken: string | null = 'expired') {
  let token = initialToken;
  const onRefreshed = vi.fn((t: string) => {
    token = t;
  });
  const onAuthFailed = vi.fn(() => {
    token = null;
  });
  const fetchImpl = vi.fn<typeof fetch>();
  const client = createApiClient({
    baseUrl: () => '/api/v1',
    getAccessToken: () => token,
    onRefreshed,
    onAuthFailed,
    getCartSession: () => 'cart-session-uuid',
    fetchImpl,
  });
  return { client, fetchImpl, onRefreshed, onAuthFailed, getToken: () => token };
}

const authHeader = (init?: RequestInit) => (init?.headers as Record<string, string> | undefined)?.Authorization;

describe('api client', () => {
  it('sends bearer token, cart session header and JSON body', async () => {
    const { client, fetchImpl } = setup('tok');
    fetchImpl.mockResolvedValueOnce(json(200, { ok: true }));
    await client.post('/cart/items', { variantId: 'v1', quantity: 1 }, { query: { a: 1, b: undefined } });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('/api/v1/cart/items?a=1');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('include');
    const headers = init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer tok');
    expect(headers['x-cart-session']).toBe('cart-session-uuid');
    expect(headers['Content-Type']).toBe('application/json');
    expect(init?.body).toBe(JSON.stringify({ variantId: 'v1', quantity: 1 }));
  });

  it('refreshes on 401 and retries the request once with the new token', async () => {
    const { client, fetchImpl, onRefreshed } = setup('old');
    fetchImpl.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) return json(200, { accessToken: 'new', user: { id: 'u1' } });
      return authHeader(init) === 'Bearer new' ? json(200, { id: 'me' }) : json(401, { error: { code: 'UNAUTHORIZED', message: 'expired' } });
    });
    await expect(client.get('/me')).resolves.toEqual({ id: 'me' });
    expect(onRefreshed).toHaveBeenCalledWith('new', { id: 'u1' });
    expect(fetchImpl.mock.calls.map(([u]) => String(u))).toEqual(['/api/v1/me', '/api/v1/auth/refresh', '/api/v1/me']);
  });

  it('single-flights concurrent refreshes', async () => {
    const { client, fetchImpl } = setup('old');
    let refreshCalls = 0;
    fetchImpl.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        refreshCalls++;
        await new Promise((r) => setTimeout(r, 10));
        return json(200, { accessToken: 'new' });
      }
      return authHeader(init) === 'Bearer new' ? json(200, { url }) : json(401, { error: { code: 'UNAUTHORIZED', message: 'x' } });
    });
    const results = await Promise.all([client.get('/orders'), client.get('/addresses'), client.get('/wishlist')]);
    expect(refreshCalls).toBe(1);
    expect(results).toHaveLength(3);
  });

  it('clears the session when refresh fails and surfaces the 401', async () => {
    const { client, fetchImpl, onAuthFailed, getToken } = setup('old');
    fetchImpl.mockImplementation(async (input) =>
      String(input).endsWith('/auth/refresh')
        ? json(401, { error: { code: 'NO_REFRESH_TOKEN', message: 'Missing refresh token' } })
        : json(401, { error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }),
    );
    const err = await client.get('/orders').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(401);
    expect(onAuthFailed).toHaveBeenCalledTimes(1);
    expect(getToken()).toBeNull();
  });

  it('does not try to refresh for /auth/* endpoints', async () => {
    const { client, fetchImpl } = setup(null);
    fetchImpl.mockResolvedValueOnce(json(401, { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } }));
    await expect(client.post('/auth/login', { email: 'a', password: 'b' })).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('maps error bodies, Retry-After, 204 and network failures', async () => {
    const { client, fetchImpl } = setup('t');
    fetchImpl.mockResolvedValueOnce(json(429, { error: { code: 'RATE_LIMITED', message: 'slow down' } }, { 'Retry-After': '30' }));
    await expect(client.get('/products')).rejects.toMatchObject({ status: 429, code: 'RATE_LIMITED', retryAfter: 30 });

    fetchImpl.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(client.del('/addresses/1')).resolves.toBeUndefined();

    fetchImpl.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(client.get('/products')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('extracts zod field errors from details', () => {
    const e = new ApiError(400, 'VALIDATION_ERROR', 'Invalid', [{ path: ['email'], message: 'Invalid email' }]);
    expect(e.fieldErrors()).toEqual({ email: 'Invalid email' });
  });
});
