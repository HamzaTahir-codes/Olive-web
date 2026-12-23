import type { FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import type { Role } from '@prisma/client';
import { forbidden, unauthorized, AppError } from '../lib/errors';
import { verifyAccessToken } from '../modules/auth/tokens';
import type { AuthUser } from '../types';

function bearer(req: FastifyRequest): string | null {
  const h = req.headers.authorization;
  if (!h) return null;
  const [scheme, token] = h.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token;
}

/** Decodes the bearer token if present; never fails (used for guest/user dual routes). */
export const optionalAuth: preHandlerAsyncHookHandler = async function (req) {
  const token = bearer(req);
  if (!token) return;
  try {
    req.auth = verifyAccessToken(this.deps.config, token);
  } catch {
    req.auth = null;
  }
};

export const requireAuth: preHandlerAsyncHookHandler = async function (req) {
  const token = bearer(req);
  if (!token) throw unauthorized();
  req.auth = verifyAccessToken(this.deps.config, token);
};

export function requireRole(...roles: Role[]): preHandlerAsyncHookHandler {
  return async function (req, reply) {
    await requireAuth.call(this, req, reply);
    if (!req.auth || !roles.includes(req.auth.role)) throw forbidden(`Requires role: ${roles.join(' or ')}`);
  };
}

export function authUser(req: FastifyRequest): AuthUser {
  if (!req.auth) throw unauthorized();
  return req.auth;
}

export function assertOwner(ownerId: string, req: FastifyRequest, _reply?: FastifyReply) {
  const u = authUser(req);
  if (u.role !== 'ADMIN' && ownerId !== u.id) throw new AppError(404, 'NOT_FOUND', 'Resource not found');
}
