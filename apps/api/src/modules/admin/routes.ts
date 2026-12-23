import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { idParam, js, pageQuery, parse, slugify } from '../../lib/http';
import { AppError, badRequest, conflict, notFound } from '../../lib/errors';
import { authUser, requireRole } from '../../plugins/auth';
import { publicUser } from '../auth/service';
import { revokeAllForUser } from '../auth/tokens';
import { orderInclude, orderView, refundOrder } from '../orders/service';
import { notify } from '../notifications/service';
import { CouponBody, CouponPatch, vendorView } from '../vendor/routes';
import { adminStats } from '../vendor/service';

const VendorsQ = pageQuery.extend({
  status: z.enum(['PENDING', 'APPROVED', 'SUSPENDED', 'REJECTED']).optional(),
  q: z.string().trim().max(100).optional(),
});
const VendorPatch = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'SUSPENDED', 'REJECTED']).optional(),
  commissionPct: z.number().min(0).max(100).nullable().optional(),
});
const ProductsQ = pageQuery.extend({
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED', 'BLOCKED']).optional(),
  q: z.string().trim().max(100).optional(),
  vendorId: z.string().max(64).optional(),
});
const ProductPatch = z.object({ status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED', 'BLOCKED']) });
const CategoryBody = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/).optional(),
  parentId: z.string().max(64).nullable().optional(),
  imageUrl: z.url().max(2048).nullable().optional(),
  sortOrder: z.number().int().min(0).max(10_000).default(0),
});
const CategoryPatch = CategoryBody.partial();
const OrdersQ = pageQuery.extend({
  status: z.enum(['PENDING_PAYMENT', 'PAID', 'PARTIALLY_SHIPPED', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED']).optional(),
  q: z.string().trim().max(100).optional(),
});
const UsersQ = pageQuery.extend({ role: z.enum(['CUSTOMER', 'VENDOR', 'ADMIN']).optional(), q: z.string().trim().max(100).optional() });
const UserPatch = z.object({ role: z.enum(['CUSTOMER', 'VENDOR', 'ADMIN']).optional(), disabled: z.boolean().optional() });
const ReviewsQ = pageQuery.extend({ status: z.enum(['VISIBLE', 'HIDDEN']).optional() });
const ReviewPatch = z.object({ status: z.enum(['VISIBLE', 'HIDDEN']) });
const AuditQ = pageQuery.extend({ entity: z.string().max(50).optional(), actorId: z.string().max(64).optional() });
const StatsQ = z.object({ days: z.coerce.number().int().min(7).max(365).default(30) });

const sec = [{ bearerAuth: [] }];
const tags = ['admin'];
const meta = (page: number, limit: number, total: number) => ({ page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) });

export default async function adminRoutes(app: FastifyInstance) {
  const { prisma, prismaRead, cache, queues, config } = app.deps;

  // All /admin routes require ADMIN.
  app.addHook('onRoute', (route) => {
    if (route.url.startsWith('/api/v1/admin') || route.url.startsWith('/admin')) {
      const guard = requireRole('ADMIN');
      route.preHandler = route.preHandler ? [guard, ...([] as any[]).concat(route.preHandler)] : [guard];
    }
  });

  const audit = (req: FastifyRequest, action: string, entity: string, entityId: string | null, m?: unknown) =>
    prisma.auditLog
      .create({ data: { actorId: authUser(req).id, action, entity, entityId, meta: (m ?? undefined) as Prisma.InputJsonValue } })
      .catch((err) => req.log.error({ err }, 'audit log failed'));

  app.get('/admin/stats', { schema: { tags, querystring: js(StatsQ), security: sec } }, async (req) => {
    const { days } = parse(StatsQ, req.query);
    return adminStats(prismaRead, days);
  });

  // ---- vendors ----
  app.get('/admin/vendors', { schema: { tags, querystring: js(VendorsQ), security: sec } }, async (req) => {
    const q = parse(VendorsQ, req.query);
    const where: Prisma.VendorWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.q ? { OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { slug: { contains: q.q.toLowerCase() } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.vendor.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        include: { owner: { select: { id: true, email: true, name: true } }, _count: { select: { products: true } } },
      }),
      prisma.vendor.count({ where }),
    ]);
    return { data: rows.map((v) => ({ ...vendorView(v), owner: v.owner, productCount: v._count.products })), meta: meta(q.page, q.limit, total) };
  });

  app.patch('/admin/vendors/:id', { schema: { tags, body: js(VendorPatch), security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const body = parse(VendorPatch, req.body);
    const before = await prisma.vendor.findUnique({ where: { id }, include: { owner: { select: { id: true, email: true, name: true } } } });
    if (!before) throw notFound('Vendor');
    const updated = await prisma.vendor.update({ where: { id }, data: body });
    if (body.status === 'APPROVED' && before.status !== 'APPROVED') {
      await notify(prisma, before.owner.id, 'VENDOR_APPROVED', 'Your store is approved!', 'You can now publish products on Olivia Market.');
      await queues.email({
        template: 'vendor-approved',
        to: before.owner.email,
        data: { name: before.owner.name, vendorName: before.name, url: `${config.WEB_URL}/vendor` },
      });
    }
    await audit(req, 'vendor.update', 'Vendor', id, { before: { status: before.status, commissionPct: before.commissionPct }, after: body });
    await cache.invalidate('vendors', 'products', 'categories');
    return vendorView(updated);
  });

  // ---- products ----
  app.get('/admin/products', { schema: { tags, querystring: js(ProductsQ), security: sec } }, async (req) => {
    const q = parse(ProductsQ, req.query);
    const where: Prisma.ProductWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.vendorId ? { vendorId: q.vendorId } : {}),
      ...(q.q ? { title: { contains: q.q, mode: 'insensitive' } } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        include: {
          vendor: { select: { id: true, name: true, slug: true, status: true } },
          category: { select: { id: true, name: true, slug: true } },
          images: { take: 1, orderBy: { sortOrder: 'asc' } },
          variants: { select: { id: true, name: true, priceCents: true, stock: true, isActive: true } },
        },
      }),
      prisma.product.count({ where }),
    ]);
    return { data, meta: meta(q.page, q.limit, total) };
  });

  app.patch('/admin/products/:id', { schema: { tags, body: js(ProductPatch), security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const body = parse(ProductPatch, req.body);
    const before = await prisma.product.findUnique({ where: { id }, select: { status: true } });
    if (!before) throw notFound('Product');
    const updated = await prisma.product.update({ where: { id }, data: { status: body.status } });
    await audit(req, 'product.status', 'Product', id, { from: before.status, to: body.status });
    await cache.invalidate('products', 'categories');
    return updated;
  });

  // ---- categories ----
  app.get('/admin/categories', { schema: { tags, security: sec } }, async () => {
    const rows = await prisma.category.findMany({ orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }], include: { _count: { select: { products: true } } } });
    return { data: rows.map(({ _count, ...c }) => ({ ...c, productCount: _count.products })) };
  });

  app.post('/admin/categories', { schema: { tags, body: js(CategoryBody), security: sec } }, async (req, reply) => {
    const body = parse(CategoryBody, req.body);
    const slug = body.slug ?? slugify(body.name);
    if (body.parentId && !(await prisma.category.findUnique({ where: { id: body.parentId } })))
      throw badRequest('Parent category not found', undefined, 'INVALID_PARENT');
    const cat = await prisma.category.create({ data: { ...body, slug } });
    await audit(req, 'category.create', 'Category', cat.id, body);
    await cache.invalidate('categories');
    return reply.code(201).send(cat);
  });

  app.patch('/admin/categories/:id', { schema: { tags, body: js(CategoryPatch), security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const body = parse(CategoryPatch, req.body);
    if (body.parentId === id) throw badRequest('A category cannot be its own parent', undefined, 'INVALID_PARENT');
    const cat = await prisma.category.update({ where: { id }, data: body });
    await audit(req, 'category.update', 'Category', id, body);
    await cache.invalidate('categories', 'products');
    return cat;
  });

  app.delete('/admin/categories/:id', { schema: { tags, security: sec } }, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const inUse = await prisma.product.count({ where: { categoryId: id } });
    if (inUse > 0) throw conflict(`Category has ${inUse} product(s); move them first`, 'CATEGORY_IN_USE');
    const res = await prisma.category.deleteMany({ where: { id } });
    if (res.count === 0) throw notFound('Category');
    await audit(req, 'category.delete', 'Category', id);
    await cache.invalidate('categories');
    return reply.code(204).send();
  });

  // ---- orders ----
  app.get('/admin/orders', { schema: { tags, querystring: js(OrdersQ), security: sec } }, async (req) => {
    const q = parse(OrdersQ, req.query);
    const where: Prisma.OrderWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.q ? { OR: [{ number: { contains: q.q.toUpperCase() } }, { user: { email: { contains: q.q.toLowerCase() } } }] } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        include: { user: { select: { id: true, email: true, name: true } }, _count: { select: { items: true, vendorOrders: true } } },
      }),
      prisma.order.count({ where }),
    ]);
    return { data, meta: meta(q.page, q.limit, total) };
  });

  app.get('/admin/orders/:id', { schema: { tags, security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const o = await prisma.order.findUnique({
      where: { id },
      include: { ...orderInclude, user: { select: { id: true, email: true, name: true } } },
    });
    if (!o) throw notFound('Order');
    return {
      ...orderView(o),
      user: o.user,
      vendorOrders: o.vendorOrders.map((vo) => ({
        ...orderView(o).vendorOrders.find((x) => x.id === vo.id),
        commissionCents: vo.commissionCents,
        payoutCents: vo.payoutCents,
        payoutId: vo.payoutId,
      })),
    };
  });

  app.post('/admin/orders/:id/refund', { schema: { tags, summary: 'Full refund', security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const result = await refundOrder(app.deps, id);
    await audit(req, 'order.refund', 'Order', id, result);
    return result;
  });

  // ---- users ----
  app.get('/admin/users', { schema: { tags, querystring: js(UsersQ), security: sec } }, async (req) => {
    const q = parse(UsersQ, req.query);
    const where: Prisma.UserWhereInput = {
      ...(q.role ? { role: q.role } : {}),
      ...(q.q ? { OR: [{ email: { contains: q.q.toLowerCase() } }, { name: { contains: q.q, mode: 'insensitive' } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        include: { vendor: { select: { id: true, slug: true, name: true, status: true } }, _count: { select: { orders: true } } },
      }),
      prisma.user.count({ where }),
    ]);
    return { data: rows.map((u) => ({ ...publicUser(u), disabled: u.disabled, orderCount: u._count.orders })), meta: meta(q.page, q.limit, total) };
  });

  app.patch('/admin/users/:id', { schema: { tags, body: js(UserPatch), security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const body = parse(UserPatch, req.body);
    if (id === authUser(req).id) throw new AppError(400, 'CANNOT_MODIFY_SELF', 'You cannot change your own role or status');
    const before = await prisma.user.findUnique({ where: { id }, select: { role: true, disabled: true } });
    if (!before) throw notFound('User');
    const u = await prisma.user.update({ where: { id }, data: body, include: { vendor: { select: { id: true, slug: true, name: true, status: true } } } });
    if (body.disabled || (body.role && body.role !== before.role)) await revokeAllForUser(prisma, id);
    await audit(req, 'user.update', 'User', id, { before, after: body });
    return { ...publicUser(u), disabled: u.disabled };
  });

  // ---- reviews ----
  app.get('/admin/reviews', { schema: { tags, querystring: js(ReviewsQ), security: sec } }, async (req) => {
    const q = parse(ReviewsQ, req.query);
    const where: Prisma.ReviewWhereInput = q.status ? { status: q.status } : {};
    const [data, total] = await Promise.all([
      prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        include: { product: { select: { id: true, title: true, slug: true } }, user: { select: { id: true, name: true, email: true } } },
      }),
      prisma.review.count({ where }),
    ]);
    return { data, meta: meta(q.page, q.limit, total) };
  });

  app.patch('/admin/reviews/:id', { schema: { tags, body: js(ReviewPatch), security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const body = parse(ReviewPatch, req.body);
    const review = await prisma.review.update({ where: { id }, data: { status: body.status } });
    await queues.recalcRating(review.productId);
    await audit(req, 'review.moderate', 'Review', id, body);
    await cache.invalidate('reviews');
    return review;
  });

  // ---- platform coupons ----
  app.get('/admin/coupons', { schema: { tags, querystring: js(pageQuery), security: sec } }, async (req) => {
    const q = parse(pageQuery, req.query);
    const where = { vendorId: null };
    const [data, total] = await Promise.all([
      prisma.coupon.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.limit, take: q.limit }),
      prisma.coupon.count({ where }),
    ]);
    return { data, meta: meta(q.page, q.limit, total) };
  });

  app.post('/admin/coupons', { schema: { tags, body: js(CouponBody), security: sec } }, async (req, reply) => {
    const body = parse(CouponBody, req.body);
    if (await prisma.coupon.findUnique({ where: { code: body.code }, select: { id: true } }))
      throw conflict('Coupon code already in use', 'COUPON_CODE_TAKEN');
    const c = await prisma.coupon.create({ data: { ...body, vendorId: null } });
    await audit(req, 'coupon.create', 'Coupon', c.id, body);
    return reply.code(201).send(c);
  });

  app.patch('/admin/coupons/:id', { schema: { tags, body: js(CouponPatch), security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const body = parse(CouponPatch, req.body);
    const c = await prisma.coupon.update({ where: { id }, data: body });
    await audit(req, 'coupon.update', 'Coupon', id, body);
    return c;
  });

  // ---- audit ----
  app.get('/admin/audit-logs', { schema: { tags, querystring: js(AuditQ), security: sec } }, async (req) => {
    const q = parse(AuditQ, req.query);
    const where: Prisma.AuditLogWhereInput = {
      ...(q.entity ? { entity: q.entity } : {}),
      ...(q.actorId ? { actorId: q.actorId } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        include: { actor: { select: { id: true, email: true, name: true } } },
      }),
      prisma.auditLog.count({ where }),
    ]);
    return { data, meta: meta(q.page, q.limit, total) };
  });
}
