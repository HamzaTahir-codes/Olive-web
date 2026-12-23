import { describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { hashPassword, verifyPassword } from '../src/lib/passwords';
import {
  hashRefresh,
  issueRefreshToken,
  rotateRefreshToken,
  signAccessToken,
  verifyAccessToken,
} from '../src/modules/auth/tokens';
import { testConfig } from './helpers';

const config = testConfig();

/** In-memory refreshToken table implementing the Prisma calls used by the token service. */
function refreshStore() {
  const rows: any[] = [];
  let n = 0;
  const match = (r: any, where: any) =>
    Object.entries(where).every(([k, v]) => (v === null ? r[k] == null : r[k] === v));
  const prisma: any = {
    refreshToken: {
      create: async ({ data }: any) => {
        const row = { id: `rt${++n}`, revokedAt: null, replacedBy: null, createdAt: new Date(), ...data };
        rows.push(row);
        return row;
      },
      findUnique: async ({ where }: any) => rows.find((r) => r.tokenHash === where.tokenHash) ?? null,
      update: async ({ where, data }: any) => Object.assign(rows.find((r) => r.id === where.id), data),
      updateMany: async ({ where, data }: any) => {
        const hit = rows.filter((r) => match(r, where));
        hit.forEach((r) => Object.assign(r, data));
        return { count: hit.length };
      },
    },
  };
  return { rows, prisma };
}

describe('passwords', () => {
  it('hashes with scrypt and verifies', async () => {
    const h = await hashPassword('Olive1234');
    expect(h.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('Olive1234', h)).toBe(true);
    expect(await verifyPassword('olive1234', h)).toBe(false);
    expect(await verifyPassword('x', 'garbage')).toBe(false);
  });
});

describe('access tokens', () => {
  it('round-trips claims', () => {
    const t = signAccessToken(config, { id: 'u1', role: 'VENDOR', email: 'v@x.test' });
    expect(verifyAccessToken(config, t)).toEqual({ id: 'u1', role: 'VENDOR', email: 'v@x.test' });
  });
  it('expires after 15 minutes by default', () => {
    const t = signAccessToken(config, { id: 'u1', role: 'CUSTOMER', email: 'c@x.test' });
    const decoded = jwt.decode(t) as jwt.JwtPayload;
    expect(decoded.exp! - decoded.iat!).toBe(900);
  });
  it('rejects tampered / foreign / expired tokens', () => {
    const foreign = jwt.sign({ role: 'ADMIN' }, 'another-secret-another-secret', { subject: 'x', issuer: 'olivia-api', audience: 'olivia' });
    expect(() => verifyAccessToken(config, foreign)).toThrowError(/Invalid access token/);
    const expired = jwt.sign({ role: 'ADMIN', email: 'a' }, config.JWT_ACCESS_SECRET, {
      subject: 'x',
      issuer: 'olivia-api',
      audience: 'olivia',
      expiresIn: -10,
    });
    try {
      verifyAccessToken(config, expired);
      expect.unreachable();
    } catch (e: any) {
      expect(e.code).toBe('TOKEN_EXPIRED');
      expect(e.statusCode).toBe(401);
    }
  });
});

describe('refresh token rotation', () => {
  it('stores only a hash and rotates within the same family', async () => {
    const { rows, prisma } = refreshStore();
    const first = await issueRefreshToken(prisma, config, 'u1');
    expect(rows[0].tokenHash).toBe(hashRefresh(config, first.token));
    expect(rows[0].tokenHash).not.toContain(first.token);
    const second = await rotateRefreshToken(prisma, config, first.token);
    expect(second.userId).toBe('u1');
    expect(second.familyId).toBe(first.familyId);
    expect(rows[0].revokedAt).toBeInstanceOf(Date);
    expect(rows[0].replacedBy).toBe(second.id);
  });

  it('detects reuse of a rotated token and revokes the whole family', async () => {
    const { rows, prisma } = refreshStore();
    const first = await issueRefreshToken(prisma, config, 'u1');
    const second = await rotateRefreshToken(prisma, config, first.token);
    await expect(rotateRefreshToken(prisma, config, first.token)).rejects.toMatchObject({ code: 'REFRESH_TOKEN_REUSED' });
    expect(rows.every((r) => r.revokedAt)).toBe(true);
    await expect(rotateRefreshToken(prisma, config, second.token)).rejects.toMatchObject({ code: 'REFRESH_TOKEN_REUSED' });
  });

  it('rejects unknown and expired tokens', async () => {
    const { rows, prisma } = refreshStore();
    await expect(rotateRefreshToken(prisma, config, 'nope')).rejects.toMatchObject({ code: 'INVALID_REFRESH_TOKEN' });
    const t = await issueRefreshToken(prisma, config, 'u1');
    rows[0].expiresAt = new Date(Date.now() - 1000);
    await expect(rotateRefreshToken(prisma, config, t.token)).rejects.toMatchObject({ code: 'REFRESH_TOKEN_EXPIRED' });
  });
});
