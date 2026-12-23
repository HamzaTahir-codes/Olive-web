import type { FastifyInstance, FastifyReply } from 'fastify';

async function readiness(app: FastifyInstance) {
  const withTimeout = <T>(p: Promise<T>, ms = 2000) =>
    Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms).unref())]);
  const checks: Record<string, 'ok' | 'fail'> = {};
  await Promise.all([
    withTimeout(app.deps.prisma.$queryRaw`SELECT 1`)
      .then(() => (checks.database = 'ok'))
      .catch(() => (checks.database = 'fail')),
    app.deps.redis
      ? withTimeout(app.deps.redis.ping())
          .then(() => (checks.redis = 'ok'))
          .catch(() => (checks.redis = 'fail'))
      : Promise.resolve((checks.redis = 'fail')),
  ]);
  const ok = Object.values(checks).every((v) => v === 'ok');
  return { ok, body: { status: ok ? 'ok' : 'degraded', checks, uptime: Math.round(process.uptime()) } };
}

async function sendReady(app: FastifyInstance, reply: FastifyReply) {
  const r = await readiness(app);
  return reply.code(r.ok ? 200 : 503).header('Cache-Control', 'no-store').send(r.body);
}

/** Root-level probes for load balancers / k8s. */
export default async function healthRoutes(app: FastifyInstance) {
  app.get('/health/live', { schema: { tags: ['health'], summary: 'Liveness probe' } }, async (_req, reply) =>
    reply.header('Cache-Control', 'no-store').send({ status: 'ok' }),
  );
  app.get('/health/ready', { schema: { tags: ['health'], summary: 'Readiness probe (DB + Redis)' } }, async (_req, reply) =>
    sendReady(app, reply),
  );
}

/** Mirror under /api/v1/health. */
export async function apiHealthRoutes(app: FastifyInstance) {
  app.get('/health', { schema: { tags: ['health'], summary: 'Readiness (mirror)' } }, async (_req, reply) =>
    sendReady(app, reply),
  );
}
