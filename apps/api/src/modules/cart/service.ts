import type { FastifyRequest } from 'fastify';
import type { Prisma, PrismaClient } from '@prisma/client';
import { badRequest } from '../../lib/errors';

export const MAX_LINE_QTY = 99;

export const cartItemInclude = {
  variant: {
    include: {
      product: {
        select: {
          id: true,
          title: true,
          slug: true,
          status: true,
          vendorId: true,
          vendor: { select: { id: true, name: true, slug: true, status: true, commissionPct: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true, alt: true } },
        },
      },
    },
  },
} satisfies Prisma.CartItemInclude;

export type CartItemFull = Prisma.CartItemGetPayload<{ include: typeof cartItemInclude }>;

export function cartSessionId(req: FastifyRequest): string | null {
  const raw = req.headers['x-cart-session'];
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (!v) return null;
  if (!/^[A-Za-z0-9-]{8,64}$/.test(v)) throw badRequest('Invalid x-cart-session header', undefined, 'INVALID_CART_SESSION');
  return v;
}

export interface CartOwner {
  userId?: string | null;
  sessionId?: string | null;
}

export async function findCart(prisma: PrismaClient, owner: CartOwner) {
  if (owner.userId) return prisma.cart.findUnique({ where: { userId: owner.userId } });
  if (owner.sessionId) return prisma.cart.findUnique({ where: { sessionId: owner.sessionId } });
  return null;
}

export async function getOrCreateCart(prisma: PrismaClient, owner: CartOwner) {
  if (owner.userId)
    return prisma.cart.upsert({ where: { userId: owner.userId }, update: {}, create: { userId: owner.userId } });
  if (owner.sessionId)
    return prisma.cart.upsert({
      where: { sessionId: owner.sessionId },
      update: {},
      create: { sessionId: owner.sessionId },
    });
  throw badRequest('Provide an x-cart-session header or sign in', undefined, 'CART_SESSION_REQUIRED');
}

export function isPurchasable(item: CartItemFull) {
  const v = item.variant;
  return v.isActive && v.product.status === 'ACTIVE' && v.product.vendor.status === 'APPROVED';
}

export function cartView(items: CartItemFull[]) {
  const view = items.map((it) => {
    const v = it.variant;
    const purchasable = isPurchasable(it);
    return {
      id: it.id,
      quantity: it.quantity,
      lineTotalCents: v.priceCents * it.quantity,
      available: purchasable && v.stock >= it.quantity,
      variant: {
        id: v.id,
        sku: v.sku,
        name: v.name,
        priceCents: v.priceCents,
        compareAtCents: v.compareAtCents,
        stock: v.stock,
        isActive: v.isActive,
      },
      product: {
        id: v.product.id,
        title: v.product.title,
        slug: v.product.slug,
        imageUrl: v.product.images[0]?.url ?? null,
        vendor: { id: v.product.vendor.id, name: v.product.vendor.name, slug: v.product.vendor.slug },
      },
    };
  });
  return {
    items: view,
    subtotalCents: view.reduce((s, i) => s + i.lineTotalCents, 0),
    itemCount: view.reduce((s, i) => s + i.quantity, 0),
  };
}

export async function loadCartItems(prisma: PrismaClient, cartId: string) {
  return prisma.cartItem.findMany({ where: { cartId }, include: cartItemInclude, orderBy: { createdAt: 'asc' } });
}

export async function getCartView(prisma: PrismaClient, owner: CartOwner) {
  const cart = await findCart(prisma, owner);
  if (!cart) return { items: [], subtotalCents: 0, itemCount: 0 };
  return cartView(await loadCartItems(prisma, cart.id));
}

/** Moves a guest cart's lines into the user's cart (quantities summed, capped by stock), then deletes the guest cart. */
export async function mergeGuestCart(prisma: PrismaClient, userId: string, sessionId: string) {
  const guest = await prisma.cart.findUnique({
    where: { sessionId },
    include: { items: { include: { variant: { select: { stock: true } } } } },
  });
  if (!guest || guest.userId) return;
  await prisma.$transaction(async (tx) => {
    const userCart = await tx.cart.upsert({ where: { userId }, update: {}, create: { userId } });
    for (const it of guest.items) {
      const existing = await tx.cartItem.findUnique({
        where: { cartId_variantId: { cartId: userCart.id, variantId: it.variantId } },
      });
      const qty = Math.min((existing?.quantity ?? 0) + it.quantity, Math.max(it.variant.stock, 1), MAX_LINE_QTY);
      if (existing) await tx.cartItem.update({ where: { id: existing.id }, data: { quantity: qty } });
      else await tx.cartItem.create({ data: { cartId: userCart.id, variantId: it.variantId, quantity: qty } });
    }
    await tx.cart.delete({ where: { id: guest.id } });
  });
}
