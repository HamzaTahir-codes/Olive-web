// Catalog helpers: categories, listings, product detail, variant selection.
import { check, fail } from 'k6';
import { api, json, list, unwrap, randomItem } from './http.js';

export function flattenCategories(tree) {
  const out = [];
  const walk = (nodes) => {
    (nodes || []).forEach((n) => {
      if (n && n.slug) out.push({ slug: n.slug, name: n.name });
      if (n && Array.isArray(n.children)) walk(n.children);
    });
  };
  walk(tree);
  return out;
}

export function getCategories() {
  const res = api.get('/categories', { name: 'GET /categories' });
  check(res, { 'categories 200': (r) => r.status === 200 });
  return flattenCategories(list(json(res)));
}

export function listProducts(query, name) {
  const qs = Object.keys(query)
    .filter((k) => query[k] !== undefined && query[k] !== '')
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(query[k])}`)
    .join('&');
  const res = api.get(`/products?${qs}`, { name: name || 'GET /products' });
  check(res, { 'product list 200': (r) => r.status === 200 });
  return list(json(res));
}

export function getProduct(slug) {
  const res = api.get(`/products/${encodeURIComponent(slug)}`, { name: 'GET /products/:slug' });
  check(res, { 'product detail 200': (r) => r.status === 200 });
  return res.status === 200 ? unwrap(json(res)) : null;
}

export function purchasableVariants(product) {
  if (!product || !Array.isArray(product.variants)) return [];
  return product.variants.filter((v) => v && v.id && v.isActive !== false && (v.stock === undefined || v.stock > 0));
}

/**
 * Snapshot used by setup(): product slugs + purchasable variant ids.
 * Fetched once per test run so VUs don't all hammer the same cold paths at t=0.
 */
export function catalogSnapshot(maxProducts) {
  const limit = Math.min(maxProducts || 48, 100);
  const categories = getCategories();
  const products = listProducts({ page: 1, limit, sort: 'newest' }, 'setup GET /products');
  const slugs = products.map((p) => p.slug).filter(Boolean);
  if (slugs.length === 0) fail(`No products returned by ${'/products'} - is the database seeded?`);

  const variants = [];
  slugs.slice(0, Math.min(slugs.length, 24)).forEach((slug) => {
    const p = getProduct(slug);
    purchasableVariants(p).forEach((v) => variants.push({ id: v.id, slug, stock: v.stock }));
  });
  return {
    categories: categories.length ? categories : [{ slug: 'table-olives', name: 'Table Olives' }],
    slugs,
    variants,
    runId: `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
  };
}

export function randomCategory(data) {
  return randomItem(data.categories);
}
