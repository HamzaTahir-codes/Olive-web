// Thin HTTP helpers: JSON bodies, auth / cart-session headers, URL grouping tags.
import http from 'k6/http';
import { sleep } from 'k6';
import { API_URL, BASE_URL, THINK_TIME_MULTIPLIER } from './config.js';

export function uuidv4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function randomItem(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Realistic pause between user actions (seconds), scaled by THINK_TIME_MULTIPLIER. */
export function think(min, max) {
  const lo = min === undefined ? 1 : min;
  const hi = max === undefined ? 4 : max;
  const t = (lo + Math.random() * (hi - lo)) * THINK_TIME_MULTIPLIER;
  if (t > 0) sleep(t);
}

function buildParams(opts) {
  const o = opts || {};
  const headers = { Accept: 'application/json' };
  if (o.json) headers['Content-Type'] = 'application/json';
  if (o.token) headers.Authorization = `Bearer ${o.token}`;
  if (o.cartSession) headers['x-cart-session'] = o.cartSession;
  const params = {
    headers,
    // name tag groups dynamic URLs (e.g. /products/:slug) to keep metric cardinality low
    tags: Object.assign({ name: o.name }, o.tags || {}),
    // discardResponseBodies is on globally; opt in when we need to parse the body
    responseType: o.body === false ? 'none' : 'text',
    timeout: o.timeout || '30s',
  };
  if (o.expectedStatuses) params.responseCallback = http.expectedStatuses(...o.expectedStatuses);
  return params;
}

function apiUrl(path) {
  return path.indexOf('http') === 0 ? path : `${API_URL}${path}`;
}

export const api = {
  get(path, opts) {
    return http.get(apiUrl(path), buildParams(opts));
  },
  post(path, body, opts) {
    const o = Object.assign({ json: true }, opts || {});
    return http.post(apiUrl(path), body === undefined ? null : JSON.stringify(body), buildParams(o));
  },
  patch(path, body, opts) {
    const o = Object.assign({ json: true }, opts || {});
    return http.patch(apiUrl(path), JSON.stringify(body || {}), buildParams(o));
  },
  del(path, opts) {
    return http.del(apiUrl(path), null, buildParams(opts));
  },
};

/** GET a server-rendered web page (HTML). Body is discarded. */
export function webPage(path, name) {
  return http.get(`${BASE_URL}${path}`, {
    headers: { Accept: 'text/html,application/xhtml+xml' },
    tags: { name: name || `web ${path}`, kind: 'web' },
    responseType: 'none',
    redirects: 5,
  });
}

export function json(res) {
  try {
    return res.json();
  } catch (e) {
    return null;
  }
}

/** Unwrap `{ data: X }` envelopes for single resources (but not paginated `{data, meta}`). */
export function unwrap(body) {
  if (body && typeof body === 'object' && !Array.isArray(body) && body.data !== undefined && body.meta === undefined) {
    return body.data;
  }
  return body;
}

/** Extract a list from either a bare array or a paginated `{ data: [...] }`. */
export function list(body) {
  if (Array.isArray(body)) return body;
  if (body && Array.isArray(body.data)) return body.data;
  if (body && Array.isArray(body.items)) return body.items;
  return [];
}

export function fillPath(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(vars[k] === undefined ? '' : vars[k]));
}
