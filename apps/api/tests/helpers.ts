import { vi } from 'vitest';
import { buildApp } from '../src/app';
import { loadConfig, type Config } from '../src/config';
import { signAccessToken } from '../src/modules/auth/tokens';
import type { JobQueues } from '../src/lib/queues';

/** Minimal in-memory Redis covering the commands the app uses. */
export class FakeRedis {
  store = new Map<string, string>();
  calls: string[] = [];
  async get(k: string) {
    this.calls.push(`get ${k}`);
    return this.store.has(k) ? this.store.get(k)! : null;
  }
  async set(k: string, v: string, ...args: unknown[]) {
    this.calls.push(`set ${k}`);
    if (args.includes('NX') && this.store.has(k)) return null;
    this.store.set(k, v);
    return 'OK';
  }
  async incr(k: string) {
    const n = Number(this.store.get(k) ?? 0) + 1;
    this.store.set(k, String(n));
    return n;
  }
  async expire() {
    return 1;
  }
  async del(k: string) {
    return this.store.delete(k) ? 1 : 0;
  }
  async ping() {
    return 'PONG';
  }
  async quit() {
    return 'OK';
  }
  on() {
    return this;
  }
}

export function testConfig(overrides: Record<string, string> = {}): Config {
  return loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', ...overrides } as NodeJS.ProcessEnv);
}

export type PrismaMock = Record<string, any>;

/** A Prisma stand-in where each model method is a vi.fn(); `$transaction` runs callbacks against the same mock. */
export function prismaMock(): PrismaMock {
  const models = [
    'user', 'refreshToken', 'verificationToken', 'address', 'vendor', 'category', 'product', 'productImage',
    'productVariant', 'cart', 'cartItem', 'order', 'vendorOrder', 'orderItem', 'review', 'wishlist', 'coupon',
    'payout', 'notification', 'auditLog',
  ];
  const methods = [
    'findUnique', 'findUniqueOrThrow', 'findFirst', 'findMany', 'create', 'createMany', 'update', 'updateMany',
    'upsert', 'delete', 'deleteMany', 'count', 'groupBy', 'aggregate',
  ];
  const m: PrismaMock = {};
  for (const model of models) {
    m[model] = {};
    for (const meth of methods) m[model][meth] = vi.fn();
  }
  m.$queryRaw = vi.fn(async () => [{ '?column?': 1 }]);
  m.$disconnect = vi.fn(async () => undefined);
  m.$transaction = vi.fn(async (arg: any) => (typeof arg === 'function' ? arg(m) : Promise.all(arg)));
  return m;
}

export function queuesMock(): JobQueues & { email: ReturnType<typeof vi.fn>; recalcRating: ReturnType<typeof vi.fn> } {
  return { email: vi.fn(async () => undefined), recalcRating: vi.fn(async () => undefined), close: vi.fn(async () => undefined) } as any;
}

export async function makeApp(opts: { prisma?: PrismaMock; redis?: FakeRedis | null; config?: Config } = {}) {
  const prisma = opts.prisma ?? prismaMock();
  const redis = opts.redis === undefined ? new FakeRedis() : opts.redis;
  const queues = queuesMock();
  const config = opts.config ?? testConfig();
  const app = await buildApp({
    config,
    deps: { prisma: prisma as any, redis: redis as any, queues },
    rateLimit: false,
    underPressure: false,
    swagger: false,
    metrics: false,
  });
  await app.ready();
  return { app, prisma, redis, queues, config };
}

export function tokenFor(config: Config, role: 'CUSTOMER' | 'VENDOR' | 'ADMIN', id = `user-${role.toLowerCase()}`) {
  return signAccessToken(config, { id, role, email: `${role.toLowerCase()}@olivia.test` });
}
