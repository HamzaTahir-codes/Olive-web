import type { FastifyReply, FastifyRequest } from 'fastify';
import type { PrismaClient, TokenType, User, Vendor } from '@prisma/client';
import type { Config } from '../../config';
import { randomToken, sha256 } from '../../lib/passwords';
import { signAccessToken, issueRefreshToken } from './tokens';

export const REFRESH_COOKIE = 'refresh_token';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

export type UserWithVendor = User & { vendor?: Pick<Vendor, 'id' | 'slug' | 'name' | 'status'> | null };

export function publicUser(u: UserWithVendor) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    emailVerified: u.emailVerified,
    avatarUrl: u.avatarUrl,
    createdAt: u.createdAt,
    vendor: u.vendor ? { id: u.vendor.id, slug: u.vendor.slug, name: u.vendor.name, status: u.vendor.status } : null,
  };
}

export const userVendorSelect = { vendor: { select: { id: true, slug: true, name: true, status: true } } } as const;

export function setRefreshCookie(reply: FastifyReply, config: Config, token: string, expires: Date) {
  reply.setCookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: config.COOKIE_SECURE,
    sameSite: 'lax',
    path: REFRESH_COOKIE_PATH,
    expires,
  });
}

export function clearRefreshCookie(reply: FastifyReply, config: Config) {
  reply.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: config.COOKIE_SECURE,
    sameSite: 'lax',
    path: REFRESH_COOKIE_PATH,
  });
}

/** Issues access token + rotating refresh cookie for a fresh login/registration. */
export async function startSession(
  prisma: PrismaClient,
  config: Config,
  req: FastifyRequest,
  reply: FastifyReply,
  user: User,
) {
  const refresh = await issueRefreshToken(prisma, config, user.id, {
    userAgent: req.headers['user-agent'],
    ip: req.ip,
  });
  setRefreshCookie(reply, config, refresh.token, refresh.expiresAt);
  return signAccessToken(config, user);
}

export async function createOneTimeToken(prisma: PrismaClient, userId: string, type: TokenType, ttlMs: number) {
  const token = randomToken(32);
  await prisma.verificationToken.create({
    data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs) },
  });
  return token;
}

/** Atomically consumes a one-time token; returns userId or null. */
export async function consumeOneTimeToken(prisma: PrismaClient, token: string, type: TokenType) {
  const row = await prisma.verificationToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.type !== type || row.usedAt || row.expiresAt.getTime() < Date.now()) return null;
  const res = await prisma.verificationToken.updateMany({
    where: { id: row.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  return res.count === 1 ? row.userId : null;
}
