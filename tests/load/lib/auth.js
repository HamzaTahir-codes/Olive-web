// Authentication helpers (JWT access tokens, 15 min TTL).
import { check } from 'k6';
import { api, json } from './http.js';

export function login(email, password) {
  const res = api.post('/auth/login', { email, password }, { name: 'POST /auth/login' });
  const ok = check(res, {
    'login 200': (r) => r.status === 200,
    'login returns accessToken': (r) => !!(json(r) || {}).accessToken,
  });
  if (!ok) return null;
  const body = json(res);
  return { token: body.accessToken, user: body.user, obtainedAt: Date.now() };
}

/** Register a user; if it already exists (409) fall back to login. */
export function registerOrLogin(email, password, name) {
  const res = api.post(
    '/auth/register',
    { email, password, name },
    { name: 'POST /auth/register', expectedStatuses: [200, 201, 409] },
  );
  if (res.status === 200 || res.status === 201) {
    const body = json(res) || {};
    if (body.accessToken) return { token: body.accessToken, user: body.user, obtainedAt: Date.now() };
  }
  return login(email, password);
}

/** True when the token should be refreshed (older than 12 minutes). */
export function isStale(session) {
  return !session || Date.now() - session.obtainedAt > 12 * 60 * 1000;
}
