import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { idParam, js, parse } from '../../lib/http';
import { notFound } from '../../lib/errors';
import { authUser, requireAuth } from '../../plugins/auth';
import { cancelOrder, orderInclude, orderSummary, orderView } from './service';

const ListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z
    .enum(['PENDING_PAYMENT', 'PAID', 'PARTIALLY_SHIPPED', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'])
    .optional(),
});
const sec = [{ bearerAuth: [] }];

export default async function ordersRoutes(app: FastifyInstance) {
  const { prisma } = app.deps;

  app.get('/orders', { preHandler: requireAuth, schema: { tags: ['orders'], querystring: js(ListQuery), security: sec } }, async (req) => {
    const q = parse(ListQuery, req.query);
    const where = { userId: authUser(req).id, ...(q.status ? { status: q.status } : {}) };
    const [rows, total] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        include: {
          _count: { select: { items: true } },
          items: { take: 3, select: { productTitle: true, variantName: true, quantity: true } },
        },
      }),
      prisma.order.count({ where }),
    ]);
    return {
      data: rows.map((o) => ({ ...orderSummary(o), preview: o.items })),
      meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) },
    };
  });

  app.get('/orders/:id', { preHandler: requireAuth, schema: { tags: ['orders'], security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const order = await prisma.order.findFirst({ where: { id, userId: authUser(req).id }, include: orderInclude });
    if (!order) throw notFound('Order');
    return orderView(order);
  });

  app.post('/orders/:id/cancel', { preHandler: requireAuth, schema: { tags: ['orders'], summary: 'Cancel before shipping', security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const owned = await prisma.order.findFirst({ where: { id, userId: authUser(req).id }, select: { id: true } });
    if (!owned) throw notFound('Order');
    await cancelOrder(app.deps, id, { reason: 'Cancelled at your request.' });
    const order = await prisma.order.findUniqueOrThrow({ where: { id }, include: orderInclude });
    return orderView(order);
  });
}
