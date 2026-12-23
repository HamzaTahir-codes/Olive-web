import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { idParam, js, parse } from '../../lib/http';
import { badRequest, notFound } from '../../lib/errors';
import { hashPassword, verifyPassword } from '../../lib/passwords';
import { authUser, requireAuth } from '../../plugins/auth';
import { publicUser, userVendorSelect } from '../auth/service';
import { passwordSchema } from '../auth/routes';
import { revokeAllForUser } from '../auth/tokens';
import { productCard, productCardInclude } from '../catalog/serializers';

const PatchMe = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  avatarUrl: z.url().max(2048).nullable().optional(),
});
const ChangePassword = z.object({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema });

export const AddressInput = z.object({
  label: z.string().trim().max(50).nullish(),
  name: z.string().trim().max(100).nullish(),
  line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200).nullish(),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().max(100).nullish(),
  postalCode: z.string().trim().min(1).max(20),
  country: z.string().trim().length(2).toUpperCase(),
  phone: z.string().trim().max(30).nullish(),
  isDefault: z.boolean().optional(),
});
const AddressPatch = AddressInput.partial();
const ProductIdParam = z.object({ productId: z.string().min(1).max(64) });

const sec = [{ bearerAuth: [] }];

export default async function usersRoutes(app: FastifyInstance) {
  const { prisma } = app.deps;

  app.get('/me', { preHandler: requireAuth, schema: { tags: ['me'], summary: 'Current user', security: sec } }, async (req) => {
    const user = await prisma.user.findUnique({ where: { id: authUser(req).id }, include: userVendorSelect });
    if (!user) throw notFound('User');
    return publicUser(user);
  });

  app.patch(
    '/me',
    { preHandler: requireAuth, schema: { tags: ['me'], summary: 'Update profile', body: js(PatchMe), security: sec } },
    async (req) => {
      const body = parse(PatchMe, req.body);
      const user = await prisma.user.update({ where: { id: authUser(req).id }, data: body, include: userVendorSelect });
      return publicUser(user);
    },
  );

  app.post(
    '/me/change-password',
    { preHandler: requireAuth, schema: { tags: ['me'], summary: 'Change password', body: js(ChangePassword), security: sec } },
    async (req) => {
      const body = parse(ChangePassword, req.body);
      const user = await prisma.user.findUnique({ where: { id: authUser(req).id } });
      if (!user) throw notFound('User');
      if (!(await verifyPassword(body.currentPassword, user.passwordHash)))
        throw badRequest('Current password is incorrect', undefined, 'INVALID_PASSWORD');
      await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(body.newPassword) } });
      await revokeAllForUser(prisma, user.id);
      return { success: true };
    },
  );

  // ---- Addresses ----
  app.get('/addresses', { preHandler: requireAuth, schema: { tags: ['addresses'], security: sec } }, async (req) => {
    const data = await prisma.address.findMany({
      where: { userId: authUser(req).id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    return { data };
  });

  app.post(
    '/addresses',
    { preHandler: requireAuth, schema: { tags: ['addresses'], body: js(AddressInput), security: sec } },
    async (req, reply) => {
      const body = parse(AddressInput, req.body);
      const userId = authUser(req).id;
      const address = await prisma.$transaction(async (tx) => {
        const count = await tx.address.count({ where: { userId } });
        const isDefault = body.isDefault ?? count === 0;
        if (isDefault) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
        return tx.address.create({ data: { ...body, userId, isDefault } });
      });
      return reply.code(201).send(address);
    },
  );

  app.patch(
    '/addresses/:id',
    { preHandler: requireAuth, schema: { tags: ['addresses'], body: js(AddressPatch), security: sec } },
    async (req) => {
      const { id } = parse(idParam, req.params);
      const body = parse(AddressPatch, req.body);
      const userId = authUser(req).id;
      const existing = await prisma.address.findFirst({ where: { id, userId } });
      if (!existing) throw notFound('Address');
      return prisma.$transaction(async (tx) => {
        if (body.isDefault) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
        return tx.address.update({ where: { id }, data: body });
      });
    },
  );

  app.delete('/addresses/:id', { preHandler: requireAuth, schema: { tags: ['addresses'], security: sec } }, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const res = await prisma.address.deleteMany({ where: { id, userId: authUser(req).id } });
    if (res.count === 0) throw notFound('Address');
    return reply.code(204).send();
  });

  // ---- Wishlist ----
  app.get('/wishlist', { preHandler: requireAuth, schema: { tags: ['wishlist'], security: sec } }, async (req) => {
    const rows = await prisma.wishlist.findMany({
      where: { userId: authUser(req).id },
      orderBy: { createdAt: 'desc' },
      include: { product: { include: productCardInclude } },
    });
    return { data: rows.map((r) => ({ addedAt: r.createdAt, product: productCard(r.product) })) };
  });

  app.post('/wishlist/:productId', { preHandler: requireAuth, schema: { tags: ['wishlist'], security: sec } }, async (req, reply) => {
    const { productId } = parse(ProductIdParam, req.params);
    const product = await prisma.product.findUnique({ where: { id: productId }, select: { id: true } });
    if (!product) throw notFound('Product');
    const userId = authUser(req).id;
    await prisma.wishlist.upsert({
      where: { userId_productId: { userId, productId } },
      update: {},
      create: { userId, productId },
    });
    return reply.code(201).send({ productId, wishlisted: true });
  });

  app.delete('/wishlist/:productId', { preHandler: requireAuth, schema: { tags: ['wishlist'], security: sec } }, async (req) => {
    const { productId } = parse(ProductIdParam, req.params);
    await prisma.wishlist.deleteMany({ where: { userId: authUser(req).id, productId } });
    return { productId, wishlisted: false };
  });
}
