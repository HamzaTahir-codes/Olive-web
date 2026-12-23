import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { js, parse } from '../../lib/http';
import { AppError, conflict, notFound } from '../../lib/errors';
import { authUser, requireAuth } from '../../plugins/auth';
import { markOrderPaid, orderInclude, orderView } from '../orders/service';
import { CheckoutBody, placeOrder, prepareCheckout } from './service';

const OrderIdParam = z.object({ orderId: z.string().min(1).max(64) });
const sec = [{ bearerAuth: [] }];

export default async function checkoutRoutes(app: FastifyInstance) {
  const deps = app.deps;
  const { prisma, redis, config } = deps;

  app.post(
    '/checkout/quote',
    { preHandler: requireAuth, schema: { tags: ['checkout'], summary: 'Price the cart server-side', body: js(CheckoutBody), security: sec } },
    async (req) => {
      const body = parse(CheckoutBody, req.body);
      const { quote } = await prepareCheckout(deps, authUser(req).id, body, false);
      return quote;
    },
  );

  app.post(
    '/checkout',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['checkout'],
        summary: 'Place order (reserves stock, creates PaymentIntent or mock payment). Supports Idempotency-Key header.',
        body: js(CheckoutBody),
        security: sec,
      },
    },
    async (req, reply) => {
      const body = parse(CheckoutBody, req.body);
      const user = authUser(req);
      const idemHeader = req.headers['idempotency-key'];
      const idemKey = typeof idemHeader === 'string' && idemHeader.length <= 100 ? `idem:checkout:${user.id}:${idemHeader}` : null;

      if (idemKey && redis) {
        const acquired = await redis.set(idemKey, 'pending', 'EX', 60, 'NX').catch(() => 'OK');
        if (acquired !== 'OK') {
          const prev = await redis.get(idemKey).catch(() => null);
          if (prev && prev !== 'pending') return reply.code(201).send(JSON.parse(prev));
          throw conflict('This checkout is already being processed', 'CHECKOUT_IN_PROGRESS');
        }
      }
      try {
        const prepared = await prepareCheckout(deps, user.id, body, true);
        const result = await placeOrder(deps, user.id, prepared);
        if (idemKey && redis) await redis.set(idemKey, JSON.stringify(result), 'EX', 24 * 3600).catch(() => undefined);
        return reply.code(201).send(result);
      } catch (err) {
        if (idemKey && redis) await redis.del(idemKey).catch(() => undefined);
        throw err;
      }
    },
  );

  app.post(
    '/checkout/mock-confirm/:orderId',
    { preHandler: requireAuth, schema: { tags: ['checkout'], summary: 'Confirm payment in Stripe mock mode', security: sec } },
    async (req) => {
      if (!config.stripeMock) throw new AppError(404, 'NOT_FOUND', 'Mock payments are disabled');
      const { orderId } = parse(OrderIdParam, req.params);
      const order = await prisma.order.findFirst({ where: { id: orderId, userId: authUser(req).id }, select: { status: true } });
      if (!order) throw notFound('Order');
      if (order.status !== 'PENDING_PAYMENT' && order.status !== 'PAID')
        throw conflict(`Order is ${order.status}`, 'ORDER_NOT_PAYABLE');
      await markOrderPaid(deps, orderId);
      return orderView(await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude }));
    },
  );
}
