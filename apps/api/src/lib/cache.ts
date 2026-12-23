import type { RedisClient } from './redis';

const VERSION_TTL_SEC = 7 * 24 * 3600;

/** Cache namespaces. Bumping a namespace version invalidates every key built on it (O(1), no SCAN). */
export type CacheNs = 'categories' | 'products' | 'vendors' | 'reviews';

export interface CacheLogger {
  warn: (obj: unknown, msg?: string) => void;
}

/**
 * Redis cache-aside with namespace versioning ("tag" invalidation) and in-process
 * single-flight so a cold key under load triggers only one DB query per replica.
 * Values are stored pre-serialized so hits skip JSON.stringify.
 * Redis failures degrade gracefully to direct DB reads.
 */
export class Cache {
  private inflight = new Map<string, Promise<string>>();

  constructor(
    private redis: RedisClient | null,
    private defaultTtl = 120,
    private log?: CacheLogger,
  ) {}

  private async versions(ns: CacheNs[]): Promise<string> {
    if (!this.redis || ns.length === 0) return '0';
    // individual GETs (not MGET) so keys may live in different cluster slots
    const vals = await Promise.all(ns.map((n) => this.redis!.get(`cv:${n}`)));
    return vals.map((v) => v ?? '0').join('.');
  }

  async json(ns: CacheNs[], key: string, loader: () => Promise<unknown>, ttl = this.defaultTtl): Promise<string> {
    if (!this.redis) return JSON.stringify(await loader());
    let fullKey: string;
    try {
      fullKey = `c:${key}:v${await this.versions(ns)}`;
      const hit = await this.redis.get(fullKey);
      if (hit !== null) return hit;
    } catch (err) {
      this.log?.warn({ err }, 'cache read failed');
      return JSON.stringify(await loader());
    }
    const existing = this.inflight.get(fullKey);
    if (existing) return existing;
    const p = (async () => {
      const body = JSON.stringify(await loader());
      try {
        await this.redis!.set(fullKey, body, 'EX', ttl);
      } catch (err) {
        this.log?.warn({ err }, 'cache write failed');
      }
      return body;
    })().finally(() => this.inflight.delete(fullKey));
    this.inflight.set(fullKey, p);
    return p;
  }

  async invalidate(...ns: CacheNs[]): Promise<void> {
    if (!this.redis) return;
    try {
      // Redis runs with noeviction: every key needs a TTL. Version keys outlive any cached value (max TTL 300s).
      await Promise.all(
        ns.map(async (n) => {
          await this.redis!.incr(`cv:${n}`);
          await this.redis!.expire(`cv:${n}`, VERSION_TTL_SEC);
        }),
      );
    } catch (err) {
      this.log?.warn({ err }, 'cache invalidate failed');
    }
  }
}
