import { Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { productCard, productCardInclude } from './serializers';

export const ProductListQuery = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(100).optional(),
  vendor: z.string().trim().max(100).optional(),
  /** cents */
  minPrice: z.coerce.number().int().min(0).optional(),
  /** cents */
  maxPrice: z.coerce.number().int().min(0).optional(),
  origin: z.string().trim().max(100).optional(),
  rating: z.coerce.number().min(0).max(5).optional(),
  sort: z.enum(['relevance', 'price_asc', 'price_desc', 'newest', 'rating']).default('relevance'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
});
export type ProductListQuery = z.infer<typeof ProductListQuery>;

/**
 * Builds a single SQL query for filtering/sorting the public catalog.
 * Uses the generated tsvector (GIN) for full-text + pg_trgm similarity on title for typo tolerance.
 */
export function buildProductSearchSql(f: ProductListQuery): Prisma.Sql {
  const where: Prisma.Sql[] = [Prisma.sql`p."status" = 'ACTIVE'`, Prisma.sql`v."status" = 'APPROVED'`];
  const q = f.q && f.q.length > 0 ? f.q : undefined;
  if (q) {
    where.push(
      Prisma.sql`(p."searchVector" @@ websearch_to_tsquery('english', ${q}) OR ${q} <% p."title" OR p."title" ILIKE ${'%' + q + '%'})`,
    );
  }
  if (f.category) {
    where.push(
      Prisma.sql`p."categoryId" IN (SELECT c."id" FROM "Category" c WHERE c."slug" = ${f.category} OR c."parentId" IN (SELECT c2."id" FROM "Category" c2 WHERE c2."slug" = ${f.category}))`,
    );
  }
  if (f.vendor) where.push(Prisma.sql`v."slug" = ${f.vendor}`);
  if (f.origin) where.push(Prisma.sql`p."origin" ILIKE ${'%' + f.origin + '%'}`);
  if (f.rating !== undefined) where.push(Prisma.sql`p."ratingAvg" >= ${f.rating}`);
  if (f.minPrice !== undefined) where.push(Prisma.sql`mp."price" >= ${f.minPrice}`);
  if (f.maxPrice !== undefined) where.push(Prisma.sql`mp."price" <= ${f.maxPrice}`);

  let orderBy: Prisma.Sql;
  switch (f.sort) {
    case 'price_asc':
      orderBy = Prisma.sql`mp."price" ASC NULLS LAST, p."id"`;
      break;
    case 'price_desc':
      orderBy = Prisma.sql`mp."price" DESC NULLS LAST, p."id"`;
      break;
    case 'newest':
      orderBy = Prisma.sql`p."createdAt" DESC, p."id"`;
      break;
    case 'rating':
      orderBy = Prisma.sql`p."ratingAvg" DESC, p."ratingCount" DESC, p."id"`;
      break;
    default:
      orderBy = q
        ? Prisma.sql`(ts_rank_cd(p."searchVector", websearch_to_tsquery('english', ${q})) + word_similarity(${q}, p."title")) DESC, p."ratingCount" DESC, p."id"`
        : Prisma.sql`p."ratingCount" DESC, p."createdAt" DESC, p."id"`;
  }

  const offset = (f.page - 1) * f.limit;
  return Prisma.sql`
    SELECT p."id", COUNT(*) OVER()::int AS "total"
    FROM "Product" p
    JOIN "Vendor" v ON v."id" = p."vendorId"
    LEFT JOIN LATERAL (
      SELECT MIN(pv."priceCents") AS "price" FROM "ProductVariant" pv
      WHERE pv."productId" = p."id" AND pv."isActive" = true
    ) mp ON true
    WHERE ${Prisma.join(where, ' AND ')}
    ORDER BY ${orderBy}
    LIMIT ${f.limit} OFFSET ${offset}`;
}

export async function searchProducts(db: PrismaClient, f: ProductListQuery) {
  const rows = await db.$queryRaw<{ id: string; total: number }[]>(buildProductSearchSql(f));
  let total = rows[0]?.total ?? 0;
  if (rows.length === 0 && f.page > 1) {
    const all = await db.$queryRaw<{ id: string; total: number }[]>(buildProductSearchSql({ ...f, page: 1, limit: 1 }));
    total = all[0]?.total ?? 0;
  }
  const ids = rows.map((r) => r.id);
  const products = ids.length
    ? await db.product.findMany({ where: { id: { in: ids } }, include: productCardInclude })
    : [];
  const byId = new Map(products.map((p) => [p.id, p]));
  const data = ids.map((id) => byId.get(id)).filter((p): p is NonNullable<typeof p> => !!p).map(productCard);
  return {
    data,
    meta: { page: f.page, limit: f.limit, total, totalPages: Math.max(1, Math.ceil(total / f.limit)) },
  };
}

export interface CategoryNode {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  imageUrl: string | null;
  sortOrder: number;
  productCount: number;
  children: CategoryNode[];
}

export function buildCategoryTree(
  rows: { id: string; name: string; slug: string; parentId: string | null; imageUrl: string | null; sortOrder: number }[],
  counts: Map<string, number> = new Map(),
): CategoryNode[] {
  const nodes = new Map<string, CategoryNode>();
  for (const r of rows) nodes.set(r.id, { ...r, productCount: counts.get(r.id) ?? 0, children: [] });
  const roots: CategoryNode[] = [];
  for (const n of nodes.values()) {
    const parent = n.parentId ? nodes.get(n.parentId) : undefined;
    if (parent) parent.children.push(n);
    else roots.push(n);
  }
  const sort = (arr: CategoryNode[]) => {
    arr.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    arr.forEach((c) => sort(c.children));
  };
  sort(roots);
  return roots;
}
