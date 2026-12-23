import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { js, pageQuery, parse, sendPublicJson, slugParam } from '../../lib/http';
import { AppError, conflict, notFound } from '../../lib/errors';
import { authUser, requireAuth } from '../../plugins/auth';
import { ProductListQuery, buildCategoryTree, searchProducts } from './service';
import { productDetail, productDetailInclude, vendorSummary } from './serializers';

const ReviewBody = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().max(5000).optional(),
});
const SuggestQuery = z.object({ q: z.string().trim().min(1).max(100) });

const stableKey = (o: Record<string, unknown>) =>
  Object.keys(o)
    .sort()
    .filter((k) => o[k] !== undefined && o[k] !== '')
    .map((k) => `${k}=${String(o[k]).toLowerCase()}`)
    .join('&');

const PAID_STATUSES = ['PAID', 'PARTIALLY_SHIPPED', 'SHIPPED', 'DELIVERED'] as const;

export default async function catalogRoutes(app: FastifyInstance) {
  const { prismaRead: db, prisma, cache, queues } = app.deps;

  app.get('/categories', { schema: { tags: ['catalog'], summary: 'Category tree' } }, async (req, reply) => {
    const body = await cache.json(
      ['categories', 'products'],
      'categories:tree',
      async () => {
        const [rows, counts] = await Promise.all([
          db.category.findMany({
            select: { id: true, name: true, slug: true, parentId: true, imageUrl: true, sortOrder: true },
          }),
          db.product.groupBy({
            by: ['categoryId'],
            where: { status: 'ACTIVE', vendor: { status: 'APPROVED' } },
            _count: { _all: true },
          }),
        ]);
        return { data: buildCategoryTree(rows, new Map(counts.map((c) => [c.categoryId, c._count._all]))) };
      },
      300,
    );
    return sendPublicJson(req, reply, body, 300);
  });

  app.get(
    '/products',
    { schema: { tags: ['catalog'], summary: 'Search / list products', querystring: js(ProductListQuery) } },
    async (req, reply) => {
      const q = parse(ProductListQuery, req.query);
      const body = await cache.json(['products'], `products:list:${stableKey(q)}`, () => searchProducts(db, q), 120);
      return sendPublicJson(req, reply, body, 60);
    },
  );

  app.get('/products/:slug', { schema: { tags: ['catalog'], summary: 'Product detail' } }, async (req, reply) => {
    const { slug } = parse(slugParam, req.params);
    const body = await cache.json(
      ['products'],
      `products:detail:${slug}`,
      async () => {
        const p = await db.product.findUnique({ where: { slug }, include: productDetailInclude });
        if (!p || p.status !== 'ACTIVE' || p.vendor.status !== 'APPROVED') return null;
        return productDetail(p);
      },
      300,
    );
    if (body === 'null') throw notFound('Product');
    return sendPublicJson(req, reply, body, 60);
  });

  app.get(
    '/products/:slug/reviews',
    { schema: { tags: ['catalog'], summary: 'Product reviews', querystring: js(pageQuery) } },
    async (req, reply) => {
      const { slug } = parse(slugParam, req.params);
      const pq = parse(pageQuery, req.query);
      const body = await cache.json(
        ['reviews'],
        `reviews:${slug}:${pq.page}:${pq.limit}`,
        async () => {
          const product = await db.product.findUnique({ where: { slug }, select: { id: true } });
          if (!product) return null;
          const where = { productId: product.id, status: 'VISIBLE' as const };
          const [rows, total, dist] = await Promise.all([
            db.review.findMany({
              where,
              orderBy: { createdAt: 'desc' },
              skip: (pq.page - 1) * pq.limit,
              take: pq.limit,
              include: { user: { select: { id: true, name: true, avatarUrl: true } } },
            }),
            db.review.count({ where }),
            db.review.groupBy({ by: ['rating'], where, _count: { _all: true } }),
          ]);
          return {
            data: rows.map((r) => ({
              id: r.id,
              rating: r.rating,
              title: r.title,
              body: r.body,
              verifiedPurchase: !!r.orderItemId,
              createdAt: r.createdAt,
              user: { id: r.user.id, name: r.user.name, avatarUrl: r.user.avatarUrl },
            })),
            meta: {
              page: pq.page,
              limit: pq.limit,
              total,
              totalPages: Math.max(1, Math.ceil(total / pq.limit)),
              distribution: Object.fromEntries([1, 2, 3, 4, 5].map((n) => [n, dist.find((d) => d.rating === n)?._count._all ?? 0])),
            },
          };
        },
        60,
      );
      if (body === 'null') throw notFound('Product');
      return sendPublicJson(req, reply, body, 30);
    },
  );

  app.post(
    '/products/:slug/reviews',
    {
      preHandler: requireAuth,
      schema: { tags: ['catalog'], summary: 'Write a review (verified purchasers only)', body: js(ReviewBody), security: [{ bearerAuth: [] }] },
    },
    async (req, reply) => {
      const { slug } = parse(slugParam, req.params);
      const body = parse(ReviewBody, req.body);
      const user = authUser(req);
      const product = await prisma.product.findUnique({ where: { slug }, select: { id: true } });
      if (!product) throw notFound('Product');
      const purchased = await prisma.orderItem.findFirst({
        where: { productId: product.id, order: { userId: user.id, status: { in: [...PAID_STATUSES] } } },
        select: { id: true },
        orderBy: { order: { createdAt: 'desc' } },
      });
      if (!purchased) throw new AppError(403, 'NOT_PURCHASED', 'Only customers who bought this product can review it');
      try {
        const review = await prisma.review.create({
          data: { productId: product.id, userId: user.id, orderItemId: purchased.id, ...body },
        });
        await queues.recalcRating(product.id);
        await cache.invalidate('reviews');
        return reply.code(201).send(review);
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')
          throw conflict('You have already reviewed this product', 'ALREADY_REVIEWED');
        throw err;
      }
    },
  );

  app.get('/vendors', { schema: { tags: ['catalog'], summary: 'Approved vendors', querystring: js(pageQuery) } }, async (req, reply) => {
    const pq = parse(pageQuery, req.query);
    const body = await cache.json(['vendors'], `vendors:list:${pq.page}:${pq.limit}`, async () => {
      const where = { status: 'APPROVED' as const };
      const [rows, total] = await Promise.all([
        db.vendor.findMany({
          where,
          orderBy: [{ ratingCount: 'desc' }, { createdAt: 'asc' }],
          skip: (pq.page - 1) * pq.limit,
          take: pq.limit,
          include: { _count: { select: { products: { where: { status: 'ACTIVE' } } } } },
        }),
        db.vendor.count({ where }),
      ]);
      return {
        data: rows.map(vendorSummary),
        meta: { page: pq.page, limit: pq.limit, total, totalPages: Math.max(1, Math.ceil(total / pq.limit)) },
      };
    });
    return sendPublicJson(req, reply, body, 120);
  });

  app.get('/vendors/:slug', { schema: { tags: ['catalog'], summary: 'Vendor storefront' } }, async (req, reply) => {
    const { slug } = parse(slugParam, req.params);
    const body = await cache.json(['vendors'], `vendors:detail:${slug}`, async () => {
      const v = await db.vendor.findUnique({
        where: { slug },
        include: { _count: { select: { products: { where: { status: 'ACTIVE' } } } } },
      });
      if (!v || v.status !== 'APPROVED') return null;
      return { ...vendorSummary(v), supportEmail: v.supportEmail };
    });
    if (body === 'null') throw notFound('Vendor');
    return sendPublicJson(req, reply, body, 120);
  });

  app.get(
    '/vendors/:slug/products',
    { schema: { tags: ['catalog'], summary: 'Vendor products', querystring: js(ProductListQuery) } },
    async (req, reply) => {
      const { slug } = parse(slugParam, req.params);
      const q = parse(ProductListQuery, { ...(req.query as object), vendor: slug });
      const body = await cache.json(['products', 'vendors'], `vendors:products:${stableKey(q)}`, () => searchProducts(db, q));
      return sendPublicJson(req, reply, body, 60);
    },
  );

  app.get(
    '/search/suggest',
    { schema: { tags: ['catalog'], summary: 'Typeahead suggestions', querystring: js(SuggestQuery) } },
    async (req, reply) => {
      const { q } = parse(SuggestQuery, req.query);
      const body = await cache.json(['products', 'vendors', 'categories'], `suggest:${q.toLowerCase()}`, async () => {
        const like = `%${q}%`;
        const [products, categories, vendors] = await Promise.all([
          db.$queryRaw<{ title: string; slug: string }[]>`
            SELECT p."title", p."slug" FROM "Product" p JOIN "Vendor" v ON v."id" = p."vendorId"
            WHERE p."status" = 'ACTIVE' AND v."status" = 'APPROVED'
              AND (p."title" ILIKE ${like} OR ${q} <% p."title" OR p."searchVector" @@ websearch_to_tsquery('english', ${q}))
            ORDER BY word_similarity(${q}, p."title") DESC, p."ratingCount" DESC LIMIT 6`,
          db.category.findMany({ where: { name: { contains: q, mode: 'insensitive' } }, take: 3, select: { name: true, slug: true } }),
          db.vendor.findMany({
            where: { status: 'APPROVED', name: { contains: q, mode: 'insensitive' } },
            take: 3,
            select: { name: true, slug: true },
          }),
        ]);
        return [
          ...categories.map((c) => ({ type: 'category' as const, label: c.name, slug: c.slug })),
          ...vendors.map((v) => ({ type: 'vendor' as const, label: v.name, slug: v.slug })),
          ...products.map((p) => ({ type: 'product' as const, label: p.title, slug: p.slug })),
        ];
      }, 60);
      return sendPublicJson(req, reply, body, 60);
    },
  );
}
