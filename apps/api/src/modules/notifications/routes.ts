import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { idParam, js, parse } from '../../lib/http';
import { notFound } from '../../lib/errors';
import { authUser, requireAuth } from '../../plugins/auth';

const ListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  unread: z.enum(['true', 'false']).optional(),
});

const sec = [{ bearerAuth: [] }];

export default async function notificationsRoutes(app: FastifyInstance) {
  const { prisma } = app.deps;

  app.get(
    '/notifications',
    { preHandler: requireAuth, schema: { tags: ['notifications'], querystring: js(ListQuery), security: sec } },
    async (req) => {
      const q = parse(ListQuery, req.query);
      const userId = authUser(req).id;
      const where = { userId, ...(q.unread === 'true' ? { readAt: null } : {}) };
      const [data, total, unreadCount] = await Promise.all([
        prisma.notification.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (q.page - 1) * q.limit,
          take: q.limit,
        }),
        prisma.notification.count({ where }),
        prisma.notification.count({ where: { userId, readAt: null } }),
      ]);
      return {
        data,
        meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)), unreadCount },
      };
    },
  );

  app.post('/notifications/:id/read', { preHandler: requireAuth, schema: { tags: ['notifications'], security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const userId = authUser(req).id;
    const res = await prisma.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
    if (res.count === 0) {
      const exists = await prisma.notification.findFirst({ where: { id, userId }, select: { id: true } });
      if (!exists) throw notFound('Notification');
    }
    return { id, read: true };
  });

  app.post('/notifications/read-all', { preHandler: requireAuth, schema: { tags: ['notifications'], security: sec } }, async (req) => {
    const res = await prisma.notification.updateMany({
      where: { userId: authUser(req).id, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: res.count };
  });
}
