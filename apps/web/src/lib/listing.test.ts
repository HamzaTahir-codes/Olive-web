import { buildHref, parseListingQuery, toApiParams } from './listing';
import { safeNext } from './safe-next';

describe('listing URL state', () => {
  it('parses search params and ignores invalid sort', () => {
    const q = parseListingQuery({ q: ' kalamata ', sort: 'bogus', min: '10', page: '2' });
    expect(q).toMatchObject({ q: 'kalamata', sort: undefined, min: '10', page: '2' });
  });
  it('converts dollar filters to API cents and defaults sort', () => {
    const p = toApiParams({ min: '10', max: '30.5', rating: '4' }, { category: 'table-olives' });
    expect(p).toMatchObject({ minPrice: 1000, maxPrice: 3050, rating: 4, category: 'table-olives', sort: 'newest', page: 1, limit: 24 });
    expect(toApiParams({ q: 'oil' }).sort).toBe('relevance');
  });
  it('builds shareable hrefs, dropping empty values', () => {
    expect(buildHref('/shop', { origin: 'Greece', page: '3' }, { page: undefined, sort: 'price_asc' })).toBe('/shop?origin=Greece&sort=price_asc');
    expect(buildHref('/shop', {}, {})).toBe('/shop');
  });
});

describe('safeNext', () => {
  it('only allows relative same-site paths', () => {
    expect(safeNext('/checkout')).toBe('/checkout');
    expect(safeNext('https://evil.example')).toBe('/');
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext(null, '/account')).toBe('/account');
  });
});

import { normalizeBaseUrl } from './api/config';

describe('normalizeBaseUrl', () => {
  it('keeps absolute URLs and root-relative paths, rejects mangled paths', () => {
    expect(normalizeBaseUrl('/api/v1/', '/x')).toBe('/api/v1');
    expect(normalizeBaseUrl('http://api:4000/api/v1', '/x')).toBe('http://api:4000/api/v1');
    expect(normalizeBaseUrl('C:/Program Files/Git/api/v1', '/api/v1')).toBe('/api/v1');
    expect(normalizeBaseUrl(undefined, '/api/v1')).toBe('/api/v1');
  });
});
