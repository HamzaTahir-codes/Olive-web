/**
 * Retries an interactive transaction when Postgres aborts it with a transient concurrency error:
 * deadlock (40P01), serialization failure (40001) or Prisma's write-conflict code (P2034).
 * The whole transaction is all-or-nothing, so re-running it is safe.
 */
export function isRetryableTxError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown };
  if (e.code === 'P2034' || e.code === '40P01' || e.code === '40001') return true;
  const msg = typeof e.message === 'string' ? e.message : '';
  return /\b40P01\b|\b40001\b|deadlock detected|could not serialize access/i.test(msg);
}

export async function withTxRetry<T>(fn: () => Promise<T>, attempts = 4, baseDelayMs = 15): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= attempts || !isRetryableTxError(err)) throw err;
      // Exponential backoff with full jitter so the colliding transactions don't re-collide.
      const delay = Math.random() * baseDelayMs * 2 ** (attempt - 1);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}
