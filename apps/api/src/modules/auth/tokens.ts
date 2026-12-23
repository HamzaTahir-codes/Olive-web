import jwt from 'jsonwebtoken';
import type { PrismaClient, Role } from '@prisma/client';
import type { Config } from '../../config';
import { randomToken, sha256 } from '../../lib/passwords';
import { unauthorized } from '../../lib/errors';
import type { AuthUser } from '../../types';

export interface AccessClaims {
  sub: string;
  role: Role;
  email: string;
}

export function signAccessToken(config: Config, user: { id: string; role: Role; email: string }): string {
  return jwt.sign({ role: user.role, email: user.email } satisfies Omit<AccessClaims, 'sub'>, config.JWT_ACCESS_SECRET, {
    subject: user.id,
    expiresIn: config.ACCESS_TOKEN_TTL_SEC,
    issuer: 'olivia-api',
    audience: 'olivia',
    algorithm: 'HS256',
  });
}

export function verifyAccessToken(config: Config, token: string): AuthUser {
  try {
    const p = jwt.verify(token, config.JWT_ACCESS_SECRET, {
      issuer: 'olivia-api',
      audience: 'olivia',
      algorithms: ['HS256'],
    }) as jwt.JwtPayload & AccessClaims;
    if (!p.sub || !p.role) throw new Error('bad claims');
    return { id: p.sub, role: p.role, email: p.email };
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) throw unauthorized('Access token expired', 'TOKEN_EXPIRED');
    throw unauthorized('Invalid access token', 'INVALID_TOKEN');
  }
}

/**
 * Refresh tokens: opaque random strings (HMAC'd with JWT_REFRESH_SECRET + sha256) stored hashed.
 * Each login starts a "family"; every refresh rotates (old token revoked, `replacedBy` set).
 * Presenting an already-rotated token = reuse → whole family revoked (stolen token defence).
 */
export function hashRefresh(config: Config, token: string) {
  return sha256(`${config.JWT_REFRESH_SECRET}:${token}`);
}

export async function issueRefreshToken(
  prisma: PrismaClient,
  config: Config,
  userId: string,
  meta: { familyId?: string; userAgent?: string; ip?: string } = {},
) {
  const token = randomToken(48);
  const expiresAt = new Date(Date.now() + config.REFRESH_TOKEN_TTL_DAYS * 86400_000);
  const row = await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashRefresh(config, token),
      familyId: meta.familyId ?? randomToken(12),
      expiresAt,
      userAgent: meta.userAgent?.slice(0, 255),
      ip: meta.ip,
    },
  });
  return { token, expiresAt, id: row.id, familyId: row.familyId };
}

export async function rotateRefreshToken(
  prisma: PrismaClient,
  config: Config,
  presented: string,
  meta: { userAgent?: string; ip?: string } = {},
) {
  const tokenHash = hashRefresh(config, presented);
  const existing = await prisma.refreshToken.findUnique({ where: { tokenHash } });
  if (!existing) throw unauthorized('Invalid refresh token', 'INVALID_REFRESH_TOKEN');
  if (existing.revokedAt) {
    // Reuse detected: kill every token in the family.
    await prisma.refreshToken.updateMany({
      where: { familyId: existing.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw unauthorized('Refresh token reuse detected; please sign in again', 'REFRESH_TOKEN_REUSED');
  }
  if (existing.expiresAt.getTime() < Date.now()) throw unauthorized('Refresh token expired', 'REFRESH_TOKEN_EXPIRED');

  // Conditional revoke guards against two concurrent refreshes with the same token.
  const revoked = await prisma.refreshToken.updateMany({
    where: { id: existing.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (revoked.count === 0) {
    await prisma.refreshToken.updateMany({
      where: { familyId: existing.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw unauthorized('Refresh token reuse detected; please sign in again', 'REFRESH_TOKEN_REUSED');
  }
  const next = await issueRefreshToken(prisma, config, existing.userId, { ...meta, familyId: existing.familyId });
  await prisma.refreshToken.update({ where: { id: existing.id }, data: { replacedBy: next.id } });
  return { userId: existing.userId, ...next };
}

export async function revokeRefreshToken(prisma: PrismaClient, config: Config, presented: string) {
  const tokenHash = hashRefresh(config, presented);
  const existing = await prisma.refreshToken.findUnique({ where: { tokenHash } });
  if (!existing) return;
  await prisma.refreshToken.updateMany({
    where: { familyId: existing.familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllForUser(prisma: PrismaClient, userId: string) {
  await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}
