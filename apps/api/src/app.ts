import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import compress from '@fastify/compress';
import rateLimit from '@fastify/rate-limit';
import underPressure from '@fastify/under-pressure';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { randomUUID } from 'node:crypto';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import './types';
import { config as loadConfig, type Config } from './config';
import { AppError, errorBody } from './lib/errors';
import { closeDeps, createDeps, type Deps } from './lib/deps';
import { Cache } from './lib/cache';
import { noopQueues } from './lib/queues';
import healthRoutes, { apiHealthRoutes } from './modules/health/routes';
import authRoutes from './modules/auth/routes';
import usersRoutes from './modules/users/routes';
import catalogRoutes from './modules/catalog/routes';
import cartRoutes from './modules/cart/routes';
import checkoutRoutes from './modules/checkout/routes';
import ordersRoutes from './modules/orders/routes';
import vendorRoutes from './modules/vendor/routes';
import adminRoutes from './modules/admin/routes';
import uploadsRoutes from './modules/uploads/routes';
import webhooksRoutes from './modules/webhooks/routes';
import notificationsRoutes from './modules/notifications/routes';
import metricsPlugin from './plugins/metrics';

export interface BuildAppOptions {
  config?: Config;
  /** override any dependency (tests pass fakes for prisma/redis/queues) */
  deps?: Partial<Deps>;
  logger?: FastifyServerOptions['logger'];
  rateLimit?: boolean;
  underPressure?: boolean;
  swagger?: boolean;
  metrics?: boolean;
}

export async function buildApp(opts: BuildAppOptions = {}): Promise<FastifyInstance> {
  const config = opts.config ?? loadConfig();

  const app = Fastify({
    logger:
      opts.logger ??
      (config.LOG_LEVEL === 'silent'
        ? false
        : {
            level: config.LOG_LEVEL,
            redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
          }),
    // behind NGINX / ALB: honour X-Forwarded-* (TRUST_PROXY=false to disable)
    trustProxy: config.TRUST_PROXY,
    bodyLimit: 1024 * 1024,
    requestIdHeader: 'x-request-id',
    genReqId: () => randomUUID(),
    // must exceed the load balancer idle timeout (ALB 60s)
    keepAliveTimeout: 72_000,
    return503OnClosing: true,
    routerOptions: { ignoreTrailingSlash: true },
  });

  const deps: Deps = opts.deps?.prisma
    ? {
        config,
        prisma: opts.deps.prisma,
        prismaRead: opts.deps.prismaRead ?? opts.deps.prisma,
        redis: opts.deps.redis ?? null,
        cache: opts.deps.cache ?? new Cache(opts.deps.redis ?? null, config.CACHE_TTL_SEC),
        queues: opts.deps.queues ?? noopQueues,
        stripe: opts.deps.stripe ?? null,
      }
    : { ...createDeps(config, app.log), ...opts.deps };

  app.decorate('deps', deps);
  app.decorateRequest('auth', null);
  app.addHook('onClose', async () => closeDeps(deps));

  // Validation is done with zod inside handlers; route JSON schemas are for OpenAPI docs only.
  app.setValidatorCompiler(() => (data) => ({ value: data }));

  // Tolerant JSON parser (empty body => {}), so POSTs without payload work.
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const text = typeof body === 'string' ? body : body.toString('utf8');
    if (!text.trim()) return done(null, {});
    try {
      done(null, JSON.parse(text));
    } catch {
      done(new AppError(400, 'INVALID_JSON', 'Request body is not valid JSON'), undefined);
    }
  });

  app.setErrorHandler((err: any, req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send(
        errorBody(
          'VALIDATION_ERROR',
          'Request validation failed',
          err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        ),
      );
    }
    if (err instanceof AppError) {
      return reply.code(err.statusCode).send(errorBody(err.code, err.message, err.details));
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002')
        return reply.code(409).send(errorBody('CONFLICT', 'A record with this value already exists', err.meta));
      if (err.code === 'P2025') return reply.code(404).send(errorBody('NOT_FOUND', 'Resource not found'));
      if (err.code === 'P2003') return reply.code(409).send(errorBody('CONFLICT', 'Related record constraint failed'));
    }
    const status: number = typeof err.statusCode === 'number' && err.statusCode >= 400 ? err.statusCode : 500;
    if (status >= 500) {
      req.log.error({ err }, 'unhandled error');
      return reply
        .code(status)
        .send(errorBody(status === 503 ? 'SERVICE_UNAVAILABLE' : 'INTERNAL_ERROR', 'Something went wrong'));
    }
    return reply.code(status).send(errorBody(err.code ?? 'ERROR', err.message ?? 'Request failed'));
  });

  app.setNotFoundHandler((req, reply) =>
    reply.code(404).send(errorBody('NOT_FOUND', `Route ${req.method} ${req.url.split('?')[0]} not found`)),
  );

  await app.register(helmet, { contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } });
  await app.register(cors, {
    origin: config.WEB_URL.split(',').map((s) => s.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-cart-session', 'x-request-id', 'Idempotency-Key', 'If-None-Match'],
    exposedHeaders: ['ETag', 'x-request-id', 'Retry-After'],
    maxAge: 600,
  });
  await app.register(cookie);
  await app.register(compress, { global: true, threshold: 1024, encodings: ['br', 'gzip', 'deflate'] });

  if (opts.rateLimit !== false) {
    await app.register(rateLimit, {
      global: true,
      max: config.RATE_LIMIT_MAX,
      timeWindow: config.RATE_LIMIT_WINDOW,
      // Shared across all replicas when Redis is available.
      redis: (deps.redis ?? undefined) as never,
      nameSpace: 'rl:',
      skipOnError: true,
      allowList: (req) => req.url.startsWith('/health') || req.url === '/metrics',
      keyGenerator: (req) => req.ip,
      errorResponseBuilder: (_req, ctx) =>
        new AppError(429, 'RATE_LIMITED', `Too many requests, retry in ${Math.ceil(ctx.ttl / 1000)}s`),
    });
  }

  if (opts.underPressure !== false) {
    await app.register(underPressure, {
      maxEventLoopDelay: 1000,
      maxEventLoopUtilization: 0.98,
      retryAfter: 10,
      pressureHandler: (req, reply, type, value) => {
        if (req.url.startsWith('/health/live') || req.url === '/metrics') return; // never fail liveness under load
        req.log.warn({ type, value }, 'load shedding');
        reply.code(503).header('Retry-After', '10').send(errorBody('SERVICE_UNAVAILABLE', 'Server is busy, please retry'));
      },
    });
  }

  if (opts.swagger !== false) {
    await app.register(swagger, {
      openapi: {
        openapi: '3.0.3',
        info: { title: 'Olivia Market API', version: '1.0.0', description: 'Multi-vendor olive marketplace API v1' },
        servers: [{ url: '/' }],
        components: {
          securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
        },
      },
    });
    await app.register(swaggerUi, { routePrefix: '/api/docs', uiConfig: { deepLinking: true } });
  }

  if (config.METRICS_ENABLED && opts.metrics !== false) await app.register(metricsPlugin);
  await app.register(healthRoutes);
  await app.register(
    async (api) => {
      await api.register(apiHealthRoutes);
      await api.register(authRoutes);
      await api.register(usersRoutes);
      await api.register(catalogRoutes);
      await api.register(cartRoutes);
      await api.register(checkoutRoutes);
      await api.register(ordersRoutes);
      await api.register(vendorRoutes);
      await api.register(adminRoutes);
      await api.register(uploadsRoutes);
      await api.register(notificationsRoutes);
      await api.register(webhooksRoutes);
    },
    { prefix: '/api/v1' },
  );

  return app;
}
