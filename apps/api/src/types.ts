import type { Role } from '@prisma/client';
import type { Deps } from './lib/deps';

export interface AuthUser {
  id: string;
  role: Role;
  email: string;
}

declare module 'fastify' {
  interface FastifyInstance {
    deps: Deps;
  }
  interface FastifyRequest {
    auth: AuthUser | null;
  }
  interface FastifyContextConfig {
    /** marks a route as using the stricter auth rate limit (documentation only) */
    authLimited?: boolean;
  }
}
