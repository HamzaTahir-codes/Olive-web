import { Queue, Worker, type Job } from 'bullmq';
import nodemailer from 'nodemailer';
import pino from 'pino';
import { config } from './config';
import { createDeps, closeDeps } from './lib/deps';
import { QUEUE, bullConnection, type EmailJob, type RatingJob } from './lib/queues';
import { BULL_PREFIX } from './lib/redis';
import { renderEmail } from './modules/notifications/templates';
import { recalcRatings, runPayouts } from './jobs/handlers';
import { expireStaleOrders } from './modules/orders/service';

/**
 * Background worker (same image as the API, entrypoint `node dist/worker.js`).
 * Queues: emails, ratings, payouts (weekly), maintenance (expire unpaid orders every 5 min).
 */
async function main() {
  const cfg = config();
  const log = pino({ level: cfg.LOG_LEVEL, name: 'olivia-worker' });
  const deps = createDeps(cfg, log, { queues: false });
  const connection = bullConnection(cfg.REDIS_URL, cfg.REDIS_CLUSTER);
  const prefix = BULL_PREFIX;

  const transport = nodemailer.createTransport({
    host: cfg.SMTP_HOST,
    port: cfg.SMTP_PORT,
    secure: cfg.SMTP_PORT === 465,
    auth: cfg.SMTP_USER ? { user: cfg.SMTP_USER, pass: cfg.SMTP_PASSWORD ?? cfg.SMTP_PASS } : undefined,
    pool: true,
    maxConnections: 5,
  });

  const workers: Worker[] = [
    new Worker<EmailJob>(
      QUEUE.emails,
      async (job: Job<EmailJob>) => {
        const mail = renderEmail(job.data.template, job.data.data);
        await transport.sendMail({ from: cfg.MAIL_FROM, to: job.data.to, ...mail });
        return { sent: true };
      },
      { connection, prefix, concurrency: 10, limiter: { max: 50, duration: 1000 } },
    ),
    new Worker<RatingJob>(QUEUE.ratings, async (job) => recalcRatings(deps.prisma, job.data.productId, deps.cache), {
      connection,
      prefix,
      concurrency: 5,
    }),
    new Worker(QUEUE.payouts, async () => ({ payouts: await runPayouts(deps.prisma, deps.stripe) }), { connection, prefix, concurrency: 1 }),
    new Worker(QUEUE.maintenance, async (job) => {
      if (job.name === 'expire-pending-orders') return { expired: await expireStaleOrders(deps) };
      return null;
    }, { connection, prefix, concurrency: 1 }),
  ];
  for (const w of workers) {
    w.on('failed', (job, err) => log.error({ queue: w.name, jobId: job?.id, err: err.message }, 'job failed'));
    w.on('completed', (job) => log.debug({ queue: w.name, jobId: job.id }, 'job completed'));
  }

  // Repeatable schedules (idempotent across worker replicas; BullMQ dedupes by scheduler id).
  const payoutsQ = new Queue(QUEUE.payouts, { connection, prefix });
  const maintenanceQ = new Queue(QUEUE.maintenance, { connection, prefix });
  await payoutsQ.upsertJobScheduler('weekly-payouts', { pattern: '0 6 * * 1', tz: 'UTC' }, { name: 'run-payouts' });
  await maintenanceQ.upsertJobScheduler('expire-pending-orders', { every: 5 * 60_000 }, { name: 'expire-pending-orders' });
  log.info('worker started');

  const shutdown = async (signal: string) => {
    log.info({ signal }, 'worker shutting down');
    // finish in-flight jobs; k8s terminationGracePeriodSeconds is 90s
    setTimeout(() => process.exit(1), cfg.SHUTDOWN_TIMEOUT_MS).unref();
    await Promise.allSettled(workers.map((w) => w.close()));
    await Promise.allSettled([payoutsQ.close(), maintenanceQ.close()]);
    transport.close();
    await closeDeps(deps);
    await connection.quit().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
