import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Prisma, Vendor } from '@prisma/client';
import { z } from 'zod';
import { idParam, js, pageQuery, parse, randomSuffix, slugify } from '../../lib/http';
import { AppError, conflict, forbidden, notFound } from '../../lib/errors';
import { authUser, requireAuth, requireRole } from '../../plugins/auth';
import { signAccessToken } from '../auth/tokens';
import { deriveOrderStatus, releaseStock } from '../orders/service';
import { notify } from '../notifications/service';
import { RANGE_DAYS, assertVendorTransition, vendorAnalytics } from './service';

// ---------- schemas ----------
const ApplyBody = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(2000).optional(),
  supportEmail: z.email().max(254),
  country: z.string().trim().length(2).toUpperCase(),
});
const VendorPatch = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  logoUrl: z.url().max(2048).nullable().optional(),
  bannerUrl: z.url().max(2048).nullable().optional(),
  supportEmail: z.email().max(254).optional(),
  country: z.string().trim().length(2).toUpperCase().optional(),
});
const VariantInput = z.object({
  sku: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(80),
  priceCents: z.number().int().min(1).max(10_000_000),
  compareAtCents: z.number().int().min(1).max(10_000_000).nullable().optional(),
  stock: z.number().int().min(0).max(1_000_000).default(0),
  weightGrams: z.number().int().min(0).max(100_000).default(0),
  isActive: z.boolean().default(true),
});
const VariantPatch = VariantInput.partial();
const ImageInput = z.object({ url: z.url().max(2048), alt: z.string().max(200).optional() });
const ProductBody = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(20_000).default(''),
  categoryId: z.string().min(1).max(64),
  origin: z.string().trim().max(120).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']).default('DRAFT'),
  images: z.array(ImageInput).max(12).default([]),
  variants: z.array(VariantInput).max(30).default([]),
});
const ProductPatch = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(20_000).optional(),
  categoryId: z.string().min(1).max(64).optional(),
  origin: z.string().trim().max(120).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']).optional(),
  images: z.array(ImageInput).max(12).optional(),
});
const ProductListQ = pageQuery.extend({
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED', 'BLOCKED']).optional(),
  q: z.string().trim().max(100).optional(),
});
const InventoryItem = z.object({ variantId: z.string().min(1).max(64), stock: z.number().int().min(0).max(1_000_000) });
const InventoryBody = z.union([z.array(InventoryItem).min(1).max(500), z.object({ items: z.array(InventoryItem).min(1).max(500) })]);
const OrdersQ = pageQuery.extend({ status: z.enum(['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']).optional() });
const VendorOrderPatch = z.object({
  status: z.enum(['PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']).optional(),
  trackingNumber: z.string().trim().max(100).nullable().optional(),
  carrier: z.string().trim().max(60).nullable().optional(),
});
export const CouponBody = z
  .object({
    code: z
      .string()
      .trim()
      .min(3)
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/, 'Letters, numbers, - and _ only')
      .transform((s) => s.toUpperCase()),
    type: z.enum(['PERCENT', 'FIXED']),
    value: z.number().int().min(1),
    minSubtotalCents: z.number().int().min(0).default(0),
    maxUses: z.number().int().min(1).nullable().optional(),
    startsAt: z.coerce.date().nullable().optional(),
    endsAt: z.coerce.date().nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .refine((c) => c.type !== 'PERCENT' || c.value <= 100, { path: ['value'], message: 'Percent must be 1-100' });
export const CouponPatch = z.object({
  value: z.number().int().min(1).optional(),
  minSubtotalCents: z.number().int().min(0).optional(),
  maxUses: z.number().int().min(1).nullable().optional(),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  isActive: z.boolean().optional(),
});
const AnalyticsQ = z.object({ range: z.enum(['7d', '30d', '90d']).default('30d') });

const sec = [{ bearerAuth: [] }];
const tags = ['vendor'];

const vendorProductInclude = {
  category: { select: { id: true, name: true, slug: true } },
  images: { orderBy: { sortOrder: 'asc' } },
  variants: { orderBy: { priceCents: 'asc' } },
} satisfies Prisma.ProductInclude;

export function vendorView(v: Vendor) {
  return { ...v, commissionPct: v.commissionPct == null ? null : Number(v.commissionPct) };
}

export async function uniqueSlug(exists: (slug: string) => Promise<boolean>, base: string): Promise<string> {
  const root = slugify(base) || 'item';
  if (!(await exists(root))) return root;
  for (let i = 0; i < 5; i++) {
    const s = `${root}-${randomSuffix(5)}`;
    if (!(await exists(s))) return s;
  }
  return `${root}-${randomSuffix(10)}`;
}

export default async function vendorRoutes(app: FastifyInstance) {
  const { prisma, cache, config, stripe, queues } = app.deps;
  const vendorOnly = requireRole('VENDOR');

  async function myVendor(req: FastifyRequest) {
    const v = await prisma.vendor.findUnique({ where: { ownerId: authUser(req).id } });
    if (!v) throw new AppError(404, 'VENDOR_NOT_FOUND', 'You do not have a vendor store yet');
    return v;
  }
  async function myProduct(req: FastifyRequest, id: string) {
    const v = await myVendor(req);
    const p = await prisma.product.findFirst({ where: { id, vendorId: v.id }, include: vendorProductInclude });
    if (!p) throw notFound('Product');
    return { vendor: v, product: p };
  }
  const assertCanPublish = (v: Vendor, status?: string) => {
    if (status === 'ACTIVE' && v.status !== 'APPROVED')
      throw forbidden('Your store must be approved before products can be published', 'VENDOR_NOT_APPROVED');
  };
  const skuFor = (title: string) => `${slugify(title).slice(0, 12).toUpperCase()}-${randomSuffix(6).toUpperCase()}`;
  const bust = () => cache.invalidate('products', 'categories', 'vendors');

  // ---------- store ----------
  app.post('/vendor/apply', { preHandler: requireAuth, schema: { tags, body: js(ApplyBody), security: sec } }, async (req, reply) => {
    const body = parse(ApplyBody, req.body);
    const user = authUser(req);
    if (user.role === 'ADMIN') throw forbidden('Admins cannot open a store');
    const existing = await prisma.vendor.findUnique({ where: { ownerId: user.id } });
    if (existing) throw conflict('You already have a store', 'ALREADY_VENDOR');
    const slug = await uniqueSlug(async (s) => !!(await prisma.vendor.findUnique({ where: { slug: s }, select: { id: true } })), body.name);
    const [vendor, updatedUser] = await prisma.$transaction([
      prisma.vendor.create({ data: { ...body, slug, ownerId: user.id, status: 'PENDING' } }),
      prisma.user.update({ where: { id: user.id }, data: { role: 'VENDOR' } }),
    ]);
    // role changed: hand back a fresh access token carrying VENDOR
    return reply.code(201).send({ vendor: vendorView(vendor), accessToken: signAccessToken(config, updatedUser) });
  });

  app.get('/vendor/me', { preHandler: vendorOnly, schema: { tags, security: sec } }, async (req) => vendorView(await myVendor(req)));

  app.patch('/vendor/me', { preHandler: vendorOnly, schema: { tags, body: js(VendorPatch), security: sec } }, async (req) => {
    const body = parse(VendorPatch, req.body);
    const v = await myVendor(req);
    const updated = await prisma.vendor.update({ where: { id: v.id }, data: body });
    await bust();
    return vendorView(updated);
  });

  // ---------- Stripe Connect ----------
  app.post('/vendor/stripe/onboard', { preHandler: vendorOnly, schema: { tags, summary: 'Stripe Connect Express onboarding link', security: sec } }, async (req) => {
    const v = await myVendor(req);
    if (!stripe) {
      await prisma.vendor.update({
        where: { id: v.id },
        data: { stripeAccountId: v.stripeAccountId ?? `acct_mock_${v.id}`, payoutsEnabled: true },
      });
      return { url: `${config.WEB_URL}/vendor/settings?stripe=connected&mock=1`, mock: true };
    }
    let accountId = v.stripeAccountId;
    if (!accountId) {
      const acct = await stripe.accounts.create(
        {
          type: 'express',
          email: v.supportEmail ?? undefined,
          country: v.country ?? undefined,
          capabilities: { transfers: { requested: true } },
          business_profile: { name: v.name },
          metadata: { vendorId: v.id },
        },
        { idempotencyKey: `acct-${v.id}` },
      );
      accountId = acct.id;
      await prisma.vendor.update({ where: { id: v.id }, data: { stripeAccountId: accountId } });
    }
    const link = await stripe.accountLinks.create({
      account: accountId,
      type: 'account_onboarding',
      refresh_url: `${config.WEB_URL}/vendor/settings?stripe=refresh`,
      return_url: `${config.WEB_URL}/vendor/settings?stripe=return`,
    });
    return { url: link.url };
  });

  app.get('/vendor/stripe/status', { preHandler: vendorOnly, schema: { tags, security: sec } }, async (req) => {
    const v = await myVendor(req);
    if (!stripe || !v.stripeAccountId)
      return { connected: !!v.stripeAccountId, payoutsEnabled: v.payoutsEnabled, detailsSubmitted: !!v.stripeAccountId, mock: !stripe };
    const acct = await stripe.accounts.retrieve(v.stripeAccountId);
    const payoutsEnabled = !!acct.payouts_enabled && !!acct.charges_enabled;
    if (payoutsEnabled !== v.payoutsEnabled) await prisma.vendor.update({ where: { id: v.id }, data: { payoutsEnabled } });
    return { connected: true, payoutsEnabled, detailsSubmitted: !!acct.details_submitted, mock: false };
  });

  // ---------- products ----------
  app.get('/vendor/products', { preHandler: vendorOnly, schema: { tags, querystring: js(ProductListQ), security: sec } }, async (req) => {
    const q = parse(ProductListQ, req.query);
    const v = await myVendor(req);
    const where: Prisma.ProductWhereInput = {
      vendorId: v.id,
      ...(q.status ? { status: q.status } : {}),
      ...(q.q ? { title: { contains: q.q, mode: 'insensitive' } } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        include: vendorProductInclude,
      }),
      prisma.product.count({ where }),
    ]);
    return { data, meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) } };
  });

  app.post('/vendor/products', { preHandler: vendorOnly, schema: { tags, body: js(ProductBody), security: sec } }, async (req, reply) => {
    const body = parse(ProductBody, req.body);
    const v = await myVendor(req);
    assertCanPublish(v, body.status);
    if (body.status === 'ACTIVE' && body.variants.length === 0)
      throw new AppError(400, 'VARIANT_REQUIRED', 'An active product needs at least one variant');
    const cat = await prisma.category.findUnique({ where: { id: body.categoryId }, select: { id: true } });
    if (!cat) throw new AppError(400, 'INVALID_CATEGORY', 'Category does not exist');
    const slug = await uniqueSlug(async (s) => !!(await prisma.product.findUnique({ where: { slug: s }, select: { id: true } })), body.title);
    const product = await prisma.product.create({
      data: {
        vendorId: v.id,
        categoryId: body.categoryId,
        title: body.title,
        slug,
        description: body.description,
        origin: body.origin ?? null,
        tags: body.tags,
        status: body.status,
        images: { create: body.images.map((im, i) => ({ url: im.url, alt: im.alt ?? body.title, sortOrder: i })) },
        variants: { create: body.variants.map((vr) => ({ ...vr, sku: vr.sku ?? skuFor(body.title) })) },
      },
      include: vendorProductInclude,
    });
    await bust();
    return reply.code(201).send(product);
  });

  app.get('/vendor/products/:id', { preHandler: vendorOnly, schema: { tags, security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    return (await myProduct(req, id)).product;
  });

  app.patch('/vendor/products/:id', { preHandler: vendorOnly, schema: { tags, body: js(ProductPatch), security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const body = parse(ProductPatch, req.body);
    const { vendor, product } = await myProduct(req, id);
    if (product.status === 'BLOCKED') throw forbidden('This product was blocked by moderation', 'PRODUCT_BLOCKED');
    assertCanPublish(vendor, body.status);
    if (body.status === 'ACTIVE' && !product.variants.some((x) => x.isActive))
      throw new AppError(400, 'VARIANT_REQUIRED', 'An active product needs at least one active variant');
    if (body.categoryId) {
      const cat = await prisma.category.findUnique({ where: { id: body.categoryId }, select: { id: true } });
      if (!cat) throw new AppError(400, 'INVALID_CATEGORY', 'Category does not exist');
    }
    const { images, ...rest } = body;
    const updated = await prisma.$transaction(async (tx) => {
      if (images) {
        await tx.productImage.deleteMany({ where: { productId: id } });
        await tx.productImage.createMany({
          data: images.map((im, i) => ({ productId: id, url: im.url, alt: im.alt ?? product.title, sortOrder: i })),
        });
      }
      return tx.product.update({ where: { id }, data: rest, include: vendorProductInclude });
    });
    await bust();
    return updated;
  });

  app.delete('/vendor/products/:id', { preHandler: vendorOnly, schema: { tags, summary: 'Delete (or archive if it has orders)', security: sec } }, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    await myProduct(req, id);
    const ordered = await prisma.orderItem.findFirst({ where: { productId: id }, select: { id: true } });
    if (ordered) await prisma.product.update({ where: { id }, data: { status: 'ARCHIVED' } });
    else await prisma.product.delete({ where: { id } });
    await bust();
    return reply.code(204).send();
  });

  // ---------- variants & inventory ----------
  app.post('/vendor/products/:id/variants', { preHandler: vendorOnly, schema: { tags, body: js(VariantInput), security: sec } }, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const body = parse(VariantInput, req.body);
    const { product } = await myProduct(req, id);
    const variant = await prisma.productVariant.create({
      data: { ...body, sku: body.sku ?? skuFor(product.title), productId: id },
    });
    await bust();
    return reply.code(201).send(variant);
  });

  async function myVariant(req: FastifyRequest, id: string) {
    const v = await myVendor(req);
    const variant = await prisma.productVariant.findFirst({ where: { id, product: { vendorId: v.id } } });
    if (!variant) throw notFound('Variant');
    return variant;
  }

  app.patch('/vendor/variants/:id', { preHandler: vendorOnly, schema: { tags, body: js(VariantPatch), security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const body = parse(VariantPatch, req.body);
    await myVariant(req, id);
    const variant = await prisma.productVariant.update({ where: { id }, data: body });
    await bust();
    return variant;
  });

  app.delete('/vendor/variants/:id', { preHandler: vendorOnly, schema: { tags, security: sec } }, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    await myVariant(req, id);
    const ordered = await prisma.orderItem.findFirst({ where: { variantId: id }, select: { id: true } });
    if (ordered) await prisma.productVariant.update({ where: { id }, data: { isActive: false } });
    else await prisma.productVariant.delete({ where: { id } });
    await bust();
    return reply.code(204).send();
  });

  app.patch('/vendor/inventory', { preHandler: vendorOnly, schema: { tags, summary: 'Bulk stock update', body: js(InventoryBody), security: sec } }, async (req) => {
    const raw = parse(InventoryBody, req.body);
    const items = Array.isArray(raw) ? raw : raw.items;
    const v = await myVendor(req);
    const ids = [...new Set(items.map((i) => i.variantId))];
    const owned = await prisma.productVariant.count({ where: { id: { in: ids }, product: { vendorId: v.id } } });
    if (owned !== ids.length) throw notFound('One or more variants');
    await prisma.$transaction(items.map((i) => prisma.productVariant.update({ where: { id: i.variantId }, data: { stock: i.stock } })));
    await bust();
    return { updated: items.length, items };
  });

  // ---------- orders ----------
  const voInclude = {
    items: true,
    order: { select: { id: true, number: true, status: true, shippingAddress: true, createdAt: true, paidAt: true, user: { select: { name: true, email: true } } } },
  } satisfies Prisma.VendorOrderInclude;

  app.get('/vendor/orders', { preHandler: vendorOnly, schema: { tags, querystring: js(OrdersQ), security: sec } }, async (req) => {
    const q = parse(OrdersQ, req.query);
    const v = await myVendor(req);
    // vendors only see orders once paid
    const where: Prisma.VendorOrderWhereInput = {
      vendorId: v.id,
      order: { status: { notIn: ['PENDING_PAYMENT'] } },
      ...(q.status ? { status: q.status } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.vendorOrder.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.limit, take: q.limit, include: voInclude }),
      prisma.vendorOrder.count({ where }),
    ]);
    return { data, meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) } };
  });

  app.get('/vendor/orders/:id', { preHandler: vendorOnly, schema: { tags, security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const v = await myVendor(req);
    const vo = await prisma.vendorOrder.findFirst({ where: { id, vendorId: v.id }, include: voInclude });
    if (!vo) throw notFound('Order');
    return vo;
  });

  app.patch('/vendor/orders/:id', { preHandler: vendorOnly, schema: { tags, body: js(VendorOrderPatch), security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const body = parse(VendorOrderPatch, req.body);
    const v = await myVendor(req);
    const vo = await prisma.vendorOrder.findFirst({ where: { id, vendorId: v.id }, include: { order: true, items: true } });
    if (!vo) throw notFound('Order');
    if (['PENDING_PAYMENT', 'CANCELLED', 'REFUNDED'].includes(vo.order.status))
      throw conflict(`Order is ${vo.order.status}`, 'ORDER_NOT_FULFILLABLE');
    const next = body.status ?? vo.status;
    assertVendorTransition(vo.status, next);

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.vendorOrder.updateMany({
        where: { id, status: vo.status },
        data: {
          status: next,
          trackingNumber: body.trackingNumber === undefined ? undefined : body.trackingNumber,
          carrier: body.carrier === undefined ? undefined : body.carrier,
          ...(next === 'SHIPPED' && vo.status !== 'SHIPPED' ? { shippedAt: new Date() } : {}),
          ...(next === 'DELIVERED' && vo.status !== 'DELIVERED' ? { deliveredAt: new Date() } : {}),
        },
      });
      if (res.count === 0) throw conflict('Order changed, please retry', 'ORDER_STATE_CHANGED');
      if (next === 'CANCELLED' && vo.status !== 'CANCELLED') await releaseStock(tx, vo.items);
      const siblings = await tx.vendorOrder.findMany({ where: { orderId: vo.orderId }, select: { status: true } });
      const orderStatus = deriveOrderStatus(vo.order.status, siblings.map((s) => s.status));
      if (orderStatus !== vo.order.status) await tx.order.update({ where: { id: vo.orderId }, data: { status: orderStatus } });
      return tx.vendorOrder.findUniqueOrThrow({ where: { id }, include: voInclude });
    });

    if (next === 'CANCELLED' && vo.status !== 'CANCELLED' && stripe && vo.order.paymentIntentId) {
      // partial refund of this vendor's share (goods - discount + shipping + proportional tax)
      const base = vo.subtotalCents - vo.discountCents;
      const orderBase = vo.order.subtotalCents - vo.order.discountCents;
      const tax = orderBase > 0 ? Math.round((vo.order.taxCents * base) / orderBase) : 0;
      await stripe.refunds
        .create({ payment_intent: vo.order.paymentIntentId, amount: base + vo.shippingCents + tax }, { idempotencyKey: `vo-refund-${vo.id}` })
        .catch((err) => req.log.error({ err }, 'partial refund failed'));
    }
    if (next !== vo.status) {
      const full = await prisma.order.findUnique({ where: { id: vo.orderId }, include: { user: { select: { id: true, email: true, name: true } } } });
      if (full) {
        await notify(prisma, full.userId, `ORDER_${next}`, `Order ${full.number}: ${v.name} ${next.toLowerCase()}`, body.trackingNumber ? `Tracking: ${body.carrier ?? ''} ${body.trackingNumber}` : `Status updated to ${next}.`);
        if (next === 'SHIPPED')
          await queues.email({
            template: 'order-shipped',
            to: full.user.email,
            data: {
              name: full.user.name,
              orderNumber: full.number,
              vendorName: v.name,
              carrier: updated.carrier,
              trackingNumber: updated.trackingNumber,
              url: `${config.WEB_URL}/account/orders/${full.id}`,
            },
          });
      }
    }
    return updated;
  });

  // ---------- coupons ----------
  app.get('/vendor/coupons', { preHandler: vendorOnly, schema: { tags, security: sec } }, async (req) => {
    const v = await myVendor(req);
    return { data: await prisma.coupon.findMany({ where: { vendorId: v.id }, orderBy: { createdAt: 'desc' } }) };
  });

  app.post('/vendor/coupons', { preHandler: vendorOnly, schema: { tags, body: js(CouponBody), security: sec } }, async (req, reply) => {
    const body = parse(CouponBody, req.body);
    const v = await myVendor(req);
    if (v.status !== 'APPROVED') throw forbidden('Your store must be approved to create coupons', 'VENDOR_NOT_APPROVED');
    const exists = await prisma.coupon.findUnique({ where: { code: body.code }, select: { id: true } });
    if (exists) throw conflict('Coupon code already in use', 'COUPON_CODE_TAKEN');
    return reply.code(201).send(await prisma.coupon.create({ data: { ...body, vendorId: v.id } }));
  });

  app.patch('/vendor/coupons/:id', { preHandler: vendorOnly, schema: { tags, body: js(CouponPatch), security: sec } }, async (req) => {
    const { id } = parse(idParam, req.params);
    const body = parse(CouponPatch, req.body);
    const v = await myVendor(req);
    const c = await prisma.coupon.findFirst({ where: { id, vendorId: v.id } });
    if (!c) throw notFound('Coupon');
    if (c.type === 'PERCENT' && body.value !== undefined && body.value > 100)
      throw new AppError(400, 'VALIDATION_ERROR', 'Percent must be 1-100');
    return prisma.coupon.update({ where: { id }, data: body });
  });

  app.delete('/vendor/coupons/:id', { preHandler: vendorOnly, schema: { tags, security: sec } }, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const v = await myVendor(req);
    const res = await prisma.coupon.deleteMany({ where: { id, vendorId: v.id } });
    if (res.count === 0) throw notFound('Coupon');
    return reply.code(204).send();
  });

  // ---------- payouts, analytics, reviews ----------
  app.get('/vendor/payouts', { preHandler: vendorOnly, schema: { tags, querystring: js(pageQuery), security: sec } }, async (req) => {
    const q = parse(pageQuery, req.query);
    const v = await myVendor(req);
    const [data, total, pending] = await Promise.all([
      prisma.payout.findMany({ where: { vendorId: v.id }, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.limit, take: q.limit }),
      prisma.payout.count({ where: { vendorId: v.id } }),
      prisma.vendorOrder.aggregate({
        where: { vendorId: v.id, payoutId: null, status: { in: ['SHIPPED', 'DELIVERED'] }, order: { status: { notIn: ['REFUNDED', 'CANCELLED'] } } },
        _sum: { payoutCents: true },
      }),
    ]);
    return {
      data,
      meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) },
      pendingBalanceCents: pending._sum.payoutCents ?? 0,
    };
  });

  app.get('/vendor/analytics', { preHandler: vendorOnly, schema: { tags, querystring: js(AnalyticsQ), security: sec } }, async (req) => {
    const { range } = parse(AnalyticsQ, req.query);
    const v = await myVendor(req);
    return vendorAnalytics(app.deps.prismaRead, v.id, RANGE_DAYS[range]);
  });

  app.get('/vendor/reviews', { preHandler: vendorOnly, schema: { tags, querystring: js(pageQuery), security: sec } }, async (req) => {
    const q = parse(pageQuery, req.query);
    const v = await myVendor(req);
    const where: Prisma.ReviewWhereInput = { product: { vendorId: v.id } };
    const [data, total] = await Promise.all([
      prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        include: { product: { select: { id: true, title: true, slug: true } }, user: { select: { id: true, name: true } } },
      }),
      prisma.review.count({ where }),
    ]);
    return { data, meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) } };
  });
}
