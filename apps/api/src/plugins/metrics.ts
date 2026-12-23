import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import client from 'prom-client';

/**
 * Prometheus metrics at GET /metrics (names are relied on by infra alerts/dashboards):
 *  - http_request_duration_seconds{method,route,status_code} histogram
 *  - default Node.js process metrics
 */
export default fp(async function metricsPlugin(app: FastifyInstance) {
  const register = new client.Registry();
  client.collectDefaultMetrics({ register });

  const httpDuration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP request duration in seconds',
    labelNames: ['method', 'route', 'status_code'] as const,
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [register],
  });

  app.addHook('onResponse', async (req, reply) => {
    const route = req.routeOptions?.url ?? 'unmatched';
    if (route === '/metrics') return;
    httpDuration.observe(
      { method: req.method, route, status_code: String(reply.statusCode) },
      reply.elapsedTime / 1000,
    );
  });

  app.get('/metrics', { schema: { hide: true }, config: { rateLimit: false } as never }, async (_req, reply) => {
    reply.header('Content-Type', register.contentType).header('Cache-Control', 'no-store');
    return register.metrics();
  });
});
