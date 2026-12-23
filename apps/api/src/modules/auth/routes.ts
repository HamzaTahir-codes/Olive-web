import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { js, parse } from '../../lib/http';
import { AppError, badRequest, conflict, unauthorized } from '../../lib/errors';
import { hashPassword, verifyPassword } from '../../lib/passwords';
import { requireAuth, authUser } from '../../plugins/auth';
import { cartSessionId, mergeGuestCart } from '../cart/service';
import {
  REFRESH_COOKIE,
  clearRefreshCookie,
  consumeOneTimeToken,
  createOneTimeToken,
  publicUser,
  setRefreshCookie,
  startSession,
  userVendorSelect,
} from './service';
import { revokeAllForUser, revokeRefreshToken, rotateRefreshToken, signAccessToken } from './tokens';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(254));
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

const RegisterBody = z.object({ email: emailSchema, password: passwordSchema, name: z.string().trim().min(1).max(100) });
const LoginBody = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
const ForgotBody = z.object({ email: emailSchema });
const ResetBody = z.object({ token: z.string().min(10).max(200), password: passwordSchema });
const VerifyBody = z.object({ token: z.string().min(10).max(200) });

const HOUR = 3600_000;
// Used to equalise timing when the email does not exist.
const DUMMY_HASH = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

export default async function authRoutes(app: FastifyInstance) {
  const { prisma, config, queues } = app.deps;
  const authLimit = { rateLimit: { max: config.AUTH_RATE_LIMIT_MAX, timeWindow: config.RATE_LIMIT_WINDOW } };

  const mergeCartIfAny = async (req: Parameters<typeof cartSessionId>[0], userId: string) => {
    try {
      const sid = cartSessionId(req);
      if (sid) await mergeGuestCart(prisma, userId, sid);
    } catch (err) {
      req.log.warn({ err }, 'cart merge on login failed');
    }
  };

  app.post(
    '/auth/register',
    { config: authLimit, schema: { tags: ['auth'], summary: 'Register a customer account', body: js(RegisterBody) } },
    async (req, reply) => {
      const body = parse(RegisterBody, req.body);
      const exists = await prisma.user.findUnique({ where: { email: body.email }, select: { id: true } });
      if (exists) throw conflict('An account with this email already exists', 'EMAIL_TAKEN');
      const user = await prisma.user.create({
        data: { email: body.email, name: body.name, passwordHash: await hashPassword(body.password) },
      });
      const verifyToken = await createOneTimeToken(prisma, user.id, 'EMAIL_VERIFY', 48 * HOUR);
      await queues.email({ template: 'welcome', to: user.email, data: { name: user.name } });
      await queues.email({
        template: 'verify-email',
        to: user.email,
        data: { name: user.name, url: `${config.WEB_URL}/verify-email?token=${verifyToken}` },
      });
      await mergeCartIfAny(req, user.id);
      const accessToken = await startSession(prisma, config, req, reply, user);
      return reply.code(201).send({ user: publicUser(user), accessToken });
    },
  );

  app.post(
    '/auth/login',
    { config: authLimit, schema: { tags: ['auth'], summary: 'Sign in', body: js(LoginBody) } },
    async (req, reply) => {
      const body = parse(LoginBody, req.body);
      const user = await prisma.user.findUnique({ where: { email: body.email }, include: userVendorSelect });
      const ok = await verifyPassword(body.password, user?.passwordHash ?? DUMMY_HASH);
      if (!user || !ok) throw unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
      if (user.disabled) throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been disabled');
      await mergeCartIfAny(req, user.id);
      const accessToken = await startSession(prisma, config, req, reply, user);
      return { user: publicUser(user), accessToken };
    },
  );

  app.post(
    '/auth/refresh',
    { config: authLimit, schema: { tags: ['auth'], summary: 'Rotate refresh cookie and get a new access token' } },
    async (req, reply) => {
      const presented = req.cookies[REFRESH_COOKIE];
      if (!presented) throw unauthorized('Missing refresh token', 'NO_REFRESH_TOKEN');
      let rotated;
      try {
        rotated = await rotateRefreshToken(prisma, config, presented, { userAgent: req.headers['user-agent'], ip: req.ip });
      } catch (err) {
        clearRefreshCookie(reply, config);
        throw err;
      }
      const user = await prisma.user.findUnique({ where: { id: rotated.userId }, include: userVendorSelect });
      if (!user || user.disabled) {
        clearRefreshCookie(reply, config);
        throw unauthorized('Account unavailable', 'ACCOUNT_DISABLED');
      }
      setRefreshCookie(reply, config, rotated.token, rotated.expiresAt);
      return { accessToken: signAccessToken(config, user), user: publicUser(user) };
    },
  );

  app.post('/auth/logout', { schema: { tags: ['auth'], summary: 'Sign out (revokes refresh token family)' } }, async (req, reply) => {
    const presented = req.cookies[REFRESH_COOKIE];
    if (presented) await revokeRefreshToken(prisma, config, presented);
    clearRefreshCookie(reply, config);
    return { success: true };
  });

  app.post(
    '/auth/forgot-password',
    { config: authLimit, schema: { tags: ['auth'], summary: 'Request a password reset email', body: js(ForgotBody) } },
    async (req) => {
      const { email } = parse(ForgotBody, req.body);
      const user = await prisma.user.findUnique({ where: { email } });
      if (user && !user.disabled) {
        const token = await createOneTimeToken(prisma, user.id, 'PASSWORD_RESET', HOUR);
        await queues.email({
          template: 'reset-password',
          to: user.email,
          data: { name: user.name, url: `${config.WEB_URL}/reset-password?token=${token}` },
        });
      }
      // Always the same response: no account enumeration.
      return { success: true };
    },
  );

  app.post(
    '/auth/reset-password',
    { config: authLimit, schema: { tags: ['auth'], summary: 'Reset password with emailed token', body: js(ResetBody) } },
    async (req) => {
      const body = parse(ResetBody, req.body);
      const userId = await consumeOneTimeToken(prisma, body.token, 'PASSWORD_RESET');
      if (!userId) throw badRequest('Reset link is invalid or has expired', undefined, 'INVALID_TOKEN');
      await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(body.password) } });
      await revokeAllForUser(prisma, userId);
      return { success: true };
    },
  );

  app.post(
    '/auth/verify-email',
    { config: authLimit, schema: { tags: ['auth'], summary: 'Verify email with token', body: js(VerifyBody) } },
    async (req) => {
      const body = parse(VerifyBody, req.body);
      const userId = await consumeOneTimeToken(prisma, body.token, 'EMAIL_VERIFY');
      if (!userId) throw badRequest('Verification link is invalid or has expired', undefined, 'INVALID_TOKEN');
      await prisma.user.update({ where: { id: userId }, data: { emailVerified: true } });
      return { success: true };
    },
  );

  app.post(
    '/auth/resend-verification',
    { config: authLimit, preHandler: requireAuth, schema: { tags: ['auth'], summary: 'Resend verification email', security: [{ bearerAuth: [] }] } },
    async (req) => {
      const user = await prisma.user.findUnique({ where: { id: authUser(req).id } });
      if (user && !user.emailVerified) {
        const token = await createOneTimeToken(prisma, user.id, 'EMAIL_VERIFY', 48 * HOUR);
        await queues.email({
          template: 'verify-email',
          to: user.email,
          data: { name: user.name, url: `${config.WEB_URL}/verify-email?token=${token}` },
        });
      }
      return { success: true };
    },
  );
}
