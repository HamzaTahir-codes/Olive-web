import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { idParam, js, parse } from '../../lib/http';
import { AppError, badRequest, notFound } from '../../lib/errors';
import { authUser, optionalAuth, requireAuth } from '../../plugins/auth';
import {
  MAX_LINE_QTY,
  cartSessionId,
  findCart,
  getCartView,
  getOrCreateCart,
  mergeGuestCart,
  type CartOwner,
} from './service';

const AddItem = z.object({ variantId: z.string().min(1).max(64), quantity: z.number().int().min(1).max(MAX_LINE_QTY).default(1) });
const PatchItem = z.object({ quantity: z.number().int().min(0).max(MAX_LINE_QTY) });

function owner(req: FastifyRequest): CartOwner {
  return req.auth ? { userId: req.auth.id } : { sessionId: cartSessionId(req) };
}

const tags = ['cart'];

export default async function cartRoutes(app: FastifyInstance) {
  const { prisma } = app.deps;

  async function assertStock(variantId: string, quantity: number) {
    const v = await prisma.productVariant.findUnique({
      where: { id: variantId },
      select: { stock: true, isActive: true, product: { select: { status: true, vendor: { select: { status: true } } } } },
    });
    if (!v || !v.isActive || v.product.status !== 'ACTIVE' || v.product.vendor.status !== 'APPROVED')
      throw notFound('Product variant');
    if (v.stock < quantity)
      throw new AppError(409, 'OUT_OF_STOCK', `Only ${v.stock} left in stock`, { variantId, available: v.stock });
  }

  app.get('/cart', { preHandler: optionalAuth, schema: { tags, summary: 'Current cart (user or x-cart-session guest)' } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    return getCartView(prisma, owner(req));
  });

  app.post('/cart/items', { preHandler: optionalAuth, schema: { tags, body: js(AddItem) } }, async (req, reply) => {
    const body = parse(AddItem, req.body);
    const o = owner(req);
    const cart = await getOrCreateCart(prisma, o);
    const existing = await prisma.cartItem.findUnique({
      where: { cartId_variantId: { cartId: cart.id, variantId: body.variantId } },
    });
    const qty = (existing?.quantity ?? 0) + body.quantity;
    if (qty > MAX_LINE_QTY) throw badRequest(`Maximum ${MAX_LINE_QTY} per item`, undefined, 'QUANTITY_LIMIT');
    await assertStock(body.variantId, qty);
    await prisma.cartItem.upsert({
      where: { cartId_variantId: { cartId: cart.id, variantId: body.variantId } },
      update: { quantity: qty },
      create: { cartId: cart.id, variantId: body.variantId, quantity: body.quantity },
    });
    await prisma.cart.update({ where: { id: cart.id }, data: { updatedAt: new Date() } });
    return reply.code(201).send(await getCartView(prisma, o));
  });

  app.patch('/cart/items/:id', { preHandler: optionalAuth, schema: { tags, body: js(PatchItem) } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const body = parse(PatchItem, req.body);
    const o = owner(req);
    const cart = await findCart(prisma, o);
    const item = cart ? await prisma.cartItem.findFirst({ where: { id, cartId: cart.id } }) : null;
    if (!item) throw notFound('Cart item');
    if (body.quantity === 0) await prisma.cartItem.delete({ where: { id } });
    else {
      await assertStock(item.variantId, body.quantity);
      await prisma.cartItem.update({ where: { id }, data: { quantity: body.quantity } });
    }
    return getCartView(prisma, o);
  });

  app.delete('/cart/items/:id', { preHandler: optionalAuth, schema: { tags } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const o = owner(req);
    const cart = await findCart(prisma, o);
    const res = cart ? await prisma.cartItem.deleteMany({ where: { id, cartId: cart.id } }) : { count: 0 };
    if (res.count === 0) throw notFound('Cart item');
    return getCartView(prisma, o);
  });

  app.post(
    '/cart/merge',
    { preHandler: requireAuth, schema: { tags, summary: 'Merge guest cart (x-cart-session) into user cart', security: [{ bearerAuth: [] }] } },
    async (req) => {
      const user = authUser(req);
      const sid = cartSessionId(req);
      if (sid) await mergeGuestCart(prisma, user.id, sid);
      return getCartView(prisma, { userId: user.id });
    },
  );
}
