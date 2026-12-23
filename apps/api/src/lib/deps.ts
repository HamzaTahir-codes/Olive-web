import { PrismaClient } from '@prisma/client';
import Stripe from 'stripe';
import type { Config } from '../config';
import { Cache } from './cache';
import { createBullQueues, type JobQueues } from './queues';
import { createRedisClient, type RedisClient } from './redis';

/** Everything with I/O lives here so tests can swap in fakes via buildApp({ deps }). */
export interface Deps {
  config: Config;
  /** primary (writes + read-your-writes) */
  prisma: PrismaClient;
  /** replica for catalog reads (falls back to primary) */
  prismaRead: PrismaClient;
  redis: RedisClient | null;
  cache: Cache;
  queues: JobQueues;
  stripe: Stripe | null;
}

export function createPrisma(url: string): PrismaClient {
  return new PrismaClient({ datasourceUrl: url, log: ['warn', 'error'] });
}

export function createStripe(config: Config): Stripe | null {
  if (!config.STRIPE_SECRET_KEY) return null;
  return new Stripe(config.STRIPE_SECRET_KEY, { maxNetworkRetries: 2, timeout: 15000 });
}

type Log = { warn: (o: unknown, m?: string) => void; error: (o: unknown, m?: string) => void };

export function createDeps(config: Config, log?: Log, opts: { queues?: boolean } = {}): Deps {
  const prisma = createPrisma(config.DATABASE_URL);
  const prismaRead = config.databaseReadUrl === config.DATABASE_URL ? prisma : createPrisma(config.databaseReadUrl);
  const redis = createRedisClient(config.REDIS_URL, config.REDIS_CLUSTER);
  redis.on('error', (err: Error) => log?.warn({ err: err.message }, 'redis error'));
  return {
    config,
    prisma,
    prismaRead,
    redis,
    cache: new Cache(redis, config.CACHE_TTL_SEC, log),
    queues: opts.queues === false ? { async email() {}, async recalcRating() {}, async close() {} } : createBullQueues(config.REDIS_URL, config.REDIS_CLUSTER, log),
    stripe: createStripe(config),
  };
}

export async function closeDeps(deps: Deps): Promise<void> {
  await Promise.allSettled([
    deps.queues.close(),
    deps.prisma.$disconnect(),
    deps.prismaRead !== deps.prisma ? deps.prismaRead.$disconnect() : Promise.resolve(),
    deps.redis ? deps.redis.quit() : Promise.resolve(),
  ]);
}
