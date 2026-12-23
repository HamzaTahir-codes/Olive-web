import { expect, type APIRequestContext } from '@playwright/test';
import type { Account } from './accounts';

/**
 * Direct API helpers (docs/API_CONTRACT.md) for arranging test data and for
 * assertions that would be brittle through the UI. Paths are relative to baseURL.
 */
const API = '/api/v1';

type Json = Record<string, any>;

function unwrap<T = Json>(body: any): T {
  return body && typeof body === 'object' && !Array.isArray(body) && 'data' in body && !('meta' in body)
    ? body.data
    : body;
}

export async function apiLogin(request: APIRequestContext, account: Account): Promise<string> {
  const res = await request.post(`${API}/auth/login`, { data: account });
  expect(res, `login ${account.email}`).toBeOK();
  const body = await res.json();
  return body.accessToken as string;
}

export async function apiRegister(
  request: APIRequestContext,
  user: { email: string; password: string; name: string },
): Promise<string> {
  const res = await request.post(`${API}/auth/register`, { data: user });
  expect(res, `register ${user.email}`).toBeOK();
  return (await res.json()).accessToken as string;
}

/** A purchasable product (active, with an in-stock active variant). */
export async function findPurchasableProduct(
  request: APIRequestContext,
): Promise<{ slug: string; title: string; variantId: string; variantName: string }> {
  const res = await request.get(`${API}/products?limit=24&sort=newest`);
  expect(res).toBeOK();
  const { data } = await res.json();
  for (const item of data as Json[]) {
    const detailRes = await request.get(`${API}/products/${item.slug}`);
    if (!detailRes.ok()) continue;
    const p = unwrap(await detailRes.json());
    const variant = (p.variants ?? []).find((v: Json) => v.isActive !== false && (v.stock ?? 1) > 5);
    if (variant) return { slug: p.slug, title: p.title, variantId: variant.id, variantName: variant.name };
  }
  throw new Error('No purchasable product found - is the database seeded?');
}

export async function applyAsVendor(
  request: APIRequestContext,
  token: string,
  vendor: { name: string; description: string; supportEmail: string; country: string },
): Promise<Json> {
  const res = await request.post(`${API}/vendor/apply`, {
    data: vendor,
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(res, 'vendor apply').toBeOK();
  return unwrap(await res.json());
}

export async function getVendorMe(request: APIRequestContext, token: string): Promise<Json> {
  const res = await request.get(`${API}/vendor/me`, { headers: { Authorization: `Bearer ${token}` } });
  expect(res).toBeOK();
  return unwrap(await res.json());
}
