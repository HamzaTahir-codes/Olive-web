import { describe, expect, it, vi } from 'vitest';
import { isRetryableTxError, withTxRetry } from '../src/lib/tx-retry';

describe('isRetryableTxError', () => {
  it('detects Postgres deadlocks surfaced through Prisma', () => {
    expect(isRetryableTxError({ message: 'PostgresError { code: "40P01", message: "deadlock detected" }' })).toBe(true);
    expect(isRetryableTxError({ code: 'P2034', message: 'write conflict' })).toBe(true);
    expect(isRetryableTxError({ message: 'could not serialize access due to concurrent update' })).toBe(true);
  });

  it('ignores business and unrelated errors', () => {
    expect(isRetryableTxError({ code: 'OUT_OF_STOCK', message: 'sold out' })).toBe(false);
    expect(isRetryableTxError(new Error('boom'))).toBe(false);
    expect(isRetryableTxError(null)).toBe(false);
  });
});

describe('withTxRetry', () => {
  it('retries a deadlocked transaction and returns the eventual result', async () => {
    const fn = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('deadlock detected'))
      .mockResolvedValueOnce('ok');
    await expect(withTxRetry(fn, 4, 0)).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('does not retry non-transient errors', async () => {
    const err = Object.assign(new Error('sold out'), { code: 'OUT_OF_STOCK' });
    const fn = vi.fn<() => Promise<string>>().mockRejectedValue(err);
    await expect(withTxRetry(fn, 4, 0)).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('gives up after the attempt budget', async () => {
    const fn = vi.fn<() => Promise<string>>().mockRejectedValue(new Error('deadlock detected'));
    await expect(withTxRetry(fn, 3, 0)).rejects.toThrow('deadlock');
    expect(fn).toHaveBeenCalledTimes(3);
  });
});
