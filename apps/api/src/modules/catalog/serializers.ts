import type { Prisma } from '@prisma/client';

export const productCardInclude = {
  vendor: { select: { id: true, name: true, slug: true } },
  category: { select: { id: true, name: true, slug: true } },
  images: { orderBy: { sortOrder: 'asc' }, take: 2, select: { url: true, alt: true } },
  variants: {
    where: { isActive: true },
    orderBy: { priceCents: 'asc' },
    select: { id: true, name: true, priceCents: true, compareAtCents: true, stock: true },
  },
} satisfies Prisma.ProductInclude;

export type ProductCardRow = Prisma.ProductGetPayload<{ include: typeof productCardInclude }>;

export function productCard(p: ProductCardRow) {
  const cheapest = p.variants[0];
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    origin: p.origin,
    tags: p.tags,
    status: p.status,
    ratingAvg: Math.round(p.ratingAvg * 10) / 10,
    ratingCount: p.ratingCount,
    priceCents: cheapest?.priceCents ?? 0,
    compareAtCents: cheapest?.compareAtCents ?? null,
    currency: 'USD',
    inStock: p.variants.some((v) => v.stock > 0),
    imageUrl: p.images[0]?.url ?? null,
    images: p.images,
    variantCount: p.variants.length,
    defaultVariantId: cheapest?.id ?? null,
    vendor: p.vendor,
    category: p.category,
    createdAt: p.createdAt,
  };
}

export const productDetailInclude = {
  vendor: {
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
      country: true,
      ratingAvg: true,
      ratingCount: true,
      status: true,
      description: true,
    },
  },
  category: { select: { id: true, name: true, slug: true, parentId: true } },
  images: { orderBy: { sortOrder: 'asc' }, select: { id: true, url: true, alt: true, sortOrder: true } },
  variants: {
    where: { isActive: true },
    orderBy: { priceCents: 'asc' },
    select: {
      id: true,
      sku: true,
      name: true,
      priceCents: true,
      compareAtCents: true,
      stock: true,
      weightGrams: true,
      isActive: true,
    },
  },
} satisfies Prisma.ProductInclude;

export type ProductDetailRow = Prisma.ProductGetPayload<{ include: typeof productDetailInclude }>;

export function productDetail(p: ProductDetailRow) {
  const { status: _vendorStatus, ...vendor } = p.vendor;
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    description: p.description,
    origin: p.origin,
    tags: p.tags,
    status: p.status,
    ratingAvg: Math.round(p.ratingAvg * 10) / 10,
    ratingCount: p.ratingCount,
    priceCents: p.variants[0]?.priceCents ?? 0,
    compareAtCents: p.variants[0]?.compareAtCents ?? null,
    currency: 'USD',
    inStock: p.variants.some((v) => v.stock > 0),
    images: p.images,
    variants: p.variants,
    vendor,
    category: p.category,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export function vendorSummary(v: {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  country: string | null;
  ratingAvg: number;
  ratingCount: number;
  createdAt: Date;
  _count?: { products: number };
}) {
  return {
    id: v.id,
    name: v.name,
    slug: v.slug,
    description: v.description,
    logoUrl: v.logoUrl,
    bannerUrl: v.bannerUrl,
    country: v.country,
    ratingAvg: Math.round(v.ratingAvg * 10) / 10,
    ratingCount: v.ratingCount,
    productCount: v._count?.products ?? undefined,
    createdAt: v.createdAt,
  };
}
