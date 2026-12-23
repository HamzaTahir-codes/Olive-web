import type { FastifyInstance } from 'fastify';
import type Stripe from 'stripe';
import { AppError } from '../../lib/errors';
import { cancelOrder, markOrderPaid } from '../orders/service';

/** Stripe webhooks — own encapsulated context so the JSON parser can keep the raw body for signature checks. */
export default async function webhooksRoutes(app: FastifyInstance) {
  const deps = app.deps;
  const { prisma, stripe, config, cache } = deps;

  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'buffer', bodyLimit: 1024 * 1024 }, (_req, body, done) =>
    done(null, body),
  );

  app.post(
    '/webhooks/stripe',
    { config: { rateLimit: false } as never, schema: { tags: ['webhooks'], summary: 'Stripe webhook (signature verified)' } },
    async (req) => {
      if (!stripe || !config.STRIPE_WEBHOOK_SECRET)
        throw new AppError(400, 'WEBHOOKS_DISABLED', 'Stripe webhooks are not configured (mock mode)');
      const sig = req.headers['stripe-signature'];
      if (typeof sig !== 'string') throw new AppError(400, 'INVALID_SIGNATURE', 'Missing Stripe-Signature header');
      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(req.body as Buffer, sig, config.STRIPE_WEBHOOK_SECRET);
      } catch {
        throw new AppError(400, 'INVALID_SIGNATURE', 'Webhook signature verification failed');
      }

      switch (event.type) {
        case 'payment_intent.succeeded': {
          const pi = event.data.object;
          const orderId = pi.metadata?.orderId;
          if (orderId) await markOrderPaid(deps, orderId);
          break;
        }
        case 'payment_intent.payment_failed':
        case 'payment_intent.canceled': {
          const pi = event.data.object;
          const orderId = pi.metadata?.orderId;
          if (orderId) {
            await cancelOrder(deps, orderId, {
              allowStatuses: ['PENDING_PAYMENT'],
              reason: 'Payment failed. Your items have been released.',
            }).catch((err) => req.log.info({ err: err.message, orderId }, 'payment failure: order not cancellable'));
          }
          break;
        }
        case 'account.updated': {
          const acct = event.data.object;
          await prisma.vendor.updateMany({
            where: { stripeAccountId: acct.id },
            data: { payoutsEnabled: !!acct.payouts_enabled && !!acct.charges_enabled },
          });
          await cache.invalidate('vendors');
          break;
        }
        default:
          req.log.debug({ type: event.type }, 'unhandled stripe event');
      }
      return { received: true };
    },
  );
}
