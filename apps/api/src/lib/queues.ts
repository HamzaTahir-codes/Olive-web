import { Queue } from 'bullmq';
import { BULL_PREFIX, createRedisClient, type RedisClient } from './redis';

export const QUEUE = {
  emails: 'emails',
  ratings: 'ratings',
  payouts: 'payouts',
  maintenance: 'maintenance',
} as const;

export type EmailTemplate =
  | 'welcome'
  | 'verify-email'
  | 'reset-password'
  | 'order-confirmation'
  | 'vendor-new-order'
  | 'vendor-approved'
  | 'order-shipped';

export interface EmailJob {
  template: EmailTemplate;
  to: string;
  data: Record<string, unknown>;
}

export interface RatingJob {
  productId: string;
}

export interface JobQueues {
  email(job: EmailJob): Promise<void>;
  recalcRating(productId: string): Promise<void>;
  close(): Promise<void>;
}

export const noopQueues: JobQueues = {
  async email() {},
  async recalcRating() {},
  async close() {},
};

export function bullConnection(redisUrl: string, cluster: boolean): RedisClient {
  return createRedisClient(redisUrl, cluster, true);
}

export const defaultJobOptions = {
  attempts: 5,
  backoff: { type: 'exponential' as const, delay: 5000 },
  removeOnComplete: { age: 24 * 3600, count: 1000 },
  removeOnFail: { age: 7 * 24 * 3600 },
};

export function createBullQueues(
  redisUrl: string,
  cluster: boolean,
  log?: { error: (o: unknown, m?: string) => void },
): JobQueues {
  const connection = bullConnection(redisUrl, cluster);
  const emails = new Queue<EmailJob>(QUEUE.emails, { connection, prefix: BULL_PREFIX, defaultJobOptions });
  const ratings = new Queue<RatingJob>(QUEUE.ratings, { connection, prefix: BULL_PREFIX, defaultJobOptions });

  const safe = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (err) {
      log?.error({ err }, 'failed to enqueue job');
    }
  };

  return {
    email: (job) => safe(() => emails.add(job.template, job)),
    // jobId dedupes bursts of rating recalcs for the same product
    recalcRating: (productId) =>
      safe(() => ratings.add('recalc', { productId }, { jobId: `rating-${productId}-${Math.floor(Date.now() / 10000)}` })),
    close: async () => {
      await Promise.allSettled([emails.close(), ratings.close()]);
      await connection.quit().catch(() => undefined);
    },
  };
}
