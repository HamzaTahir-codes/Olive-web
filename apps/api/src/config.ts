import { z } from 'zod';

const bool = (def: boolean) =>
  z
    .enum(['true', 'false', '1', '0', 'yes', 'no'])
    .optional()
    .transform((v) => (v === undefined ? def : ['true', '1', 'yes'].includes(v)));

const DEV_SECRET_A = 'dev-access-secret-change-me-please-0123456789';
const DEV_SECRET_R = 'dev-refresh-secret-change-me-please-0123456789';

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    HOST: z.string().default('0.0.0.0'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

    DATABASE_URL: z.string().default('postgresql://olivia:olivia@localhost:5432/olivia?schema=public'),
    DATABASE_READ_URL: z.string().optional(),
    /** migrations only (bypasses PgBouncer); read by Prisma CLI via schema directUrl */
    DIRECT_URL: z.string().optional(),
    REDIS_URL: z.string().default('redis://localhost:6379'),
    /** ElastiCache cluster mode → ioredis Cluster client */
    REDIS_CLUSTER: bool(false),
    TRUST_PROXY: bool(true),
    METRICS_ENABLED: bool(true),
    SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().positive().default(85_000),

    JWT_ACCESS_SECRET: z.string().min(16).default(DEV_SECRET_A),
    JWT_REFRESH_SECRET: z.string().min(16).default(DEV_SECRET_R),
    ACCESS_TOKEN_TTL_SEC: z.coerce.number().int().positive().default(15 * 60),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    /** default: true in production, false otherwise (so local http works) */
    COOKIE_SECURE: z.enum(['true', 'false', '1', '0']).optional(),

    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),

    S3_ENDPOINT: z.string().optional(),
    S3_REGION: z.string().default('us-east-1'),
    S3_BUCKET: z.string().default('olivia-uploads'),
    /** endpoint used in browser-facing presigned URLs (e.g. http://localhost:9000); defaults to S3_ENDPOINT */
    S3_PUBLIC_ENDPOINT: z.string().optional(),
    S3_FORCE_PATH_STYLE: z.enum(['true', 'false', '1', '0']).optional(),
    /** empty => AWS SDK default credential chain (IRSA) */
    S3_ACCESS_KEY: z.string().optional(),
    S3_SECRET_KEY: z.string().optional(),
    S3_PUBLIC_URL: z.string().default('http://localhost:9000/olivia-uploads'),

    SMTP_HOST: z.string().default('localhost'),
    SMTP_PORT: z.coerce.number().int().default(1025),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    /** alias of SMTP_PASSWORD */
    SMTP_PASS: z.string().optional(),
    MAIL_FROM: z.string().default('Olivia Market <no-reply@olivia.test>'),

    WEB_URL: z.string().default('http://localhost:3000'),

    PLATFORM_COMMISSION_PCT: z.coerce.number().min(0).max(100).default(10),
    SHIPPING_FLAT_CENTS: z.coerce.number().int().min(0).default(599),
    FREE_SHIPPING_THRESHOLD_CENTS: z.coerce.number().int().min(0).default(5000),
    TAX_RATE_PCT: z.coerce.number().min(0).max(50).default(0),
    PENDING_ORDER_TTL_MIN: z.coerce.number().int().positive().default(30),

    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
    RATE_LIMIT_WINDOW: z.string().default('1 minute'),
    CACHE_TTL_SEC: z.coerce.number().int().positive().default(120),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      if (env.JWT_ACCESS_SECRET === DEV_SECRET_A || env.JWT_ACCESS_SECRET.length < 32)
        ctx.addIssue({ code: 'custom', path: ['JWT_ACCESS_SECRET'], message: 'must be set (>=32 chars) in production' });
      if (env.JWT_REFRESH_SECRET === DEV_SECRET_R || env.JWT_REFRESH_SECRET.length < 32)
        ctx.addIssue({ code: 'custom', path: ['JWT_REFRESH_SECRET'], message: 'must be set (>=32 chars) in production' });
    }
  });

export type Config = Omit<z.infer<typeof EnvSchema>, 'COOKIE_SECURE'> & {
  COOKIE_SECURE: boolean;
  stripeMock: boolean;
  databaseReadUrl: string;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // Treat empty strings (e.g. `FOO=` in .env / compose) as unset.
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v !== ''));
  const parsed = EnvSchema.safeParse(cleaned);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${msg}`);
  }
  const c = parsed.data;
  return {
    ...c,
    COOKIE_SECURE: c.COOKIE_SECURE === undefined ? c.NODE_ENV === 'production' : ['true', '1'].includes(c.COOKIE_SECURE),
    STRIPE_SECRET_KEY: c.STRIPE_SECRET_KEY || undefined,
    stripeMock: !c.STRIPE_SECRET_KEY,
    databaseReadUrl: c.DATABASE_READ_URL || c.DATABASE_URL,
  };
}

let cached: Config | undefined;
export function config(): Config {
  if (!cached) cached = loadConfig();
  return cached;
}
/** test helper */
export function setConfig(c: Config) {
  cached = c;
}
