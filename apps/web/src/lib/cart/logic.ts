import type { Cart, CartLine, ProductCardData, ProductDetail, Variant } from '@/lib/api/types';

export const EMPTY_CART: Cart = { items: [], subtotalCents: 0, itemCount: 0 };
export const MAX_LINE_QTY = 99;

export function recalc(items: CartLine[]): Cart {
  const norm = items.map((i) => ({ ...i, lineTotalCents: i.variant.priceCents * i.quantity }));
  return {
    items: norm,
    subtotalCents: norm.reduce((s, i) => s + i.lineTotalCents, 0),
    itemCount: norm.reduce((s, i) => s + i.quantity, 0),
  };
}

export interface AddLineInput {
  variant: Pick<Variant, 'id' | 'name' | 'priceCents' | 'stock'> & Partial<Variant>;
  product: Pick<ProductDetail | ProductCardData, 'id' | 'title' | 'slug'> & {
    imageUrl?: string | null;
    vendor: { id: string; name: string; slug: string };
  };
  quantity: number;
}

/** Optimistic add: merge into existing line for the variant or append a pending line. */
export function applyAdd(cart: Cart | undefined, input: AddLineInput): Cart {
  const base = cart ?? EMPTY_CART;
  const existing = base.items.find((i) => i.variant.id === input.variant.id);
  const cap = (q: number) => Math.min(q, MAX_LINE_QTY, Math.max(input.variant.stock, 1));
  if (existing) {
    return recalc(base.items.map((i) => (i === existing ? { ...i, quantity: cap(i.quantity + input.quantity) } : i)));
  }
  const line: CartLine = {
    id: `optimistic-${input.variant.id}`,
    quantity: cap(input.quantity),
    lineTotalCents: 0,
    pending: true,
    variant: input.variant,
    product: {
      id: input.product.id,
      title: input.product.title,
      slug: input.product.slug,
      imageUrl: input.product.imageUrl ?? null,
      vendor: input.product.vendor,
    },
  };
  return recalc([...base.items, line]);
}

export function applyUpdate(cart: Cart | undefined, lineId: string, quantity: number): Cart {
  const base = cart ?? EMPTY_CART;
  return recalc(base.items.map((i) => (i.id === lineId ? { ...i, quantity: Math.max(1, Math.min(quantity, MAX_LINE_QTY)) } : i)));
}

export function applyRemove(cart: Cart | undefined, lineId: string): Cart {
  const base = cart ?? EMPTY_CART;
  return recalc(base.items.filter((i) => i.id !== lineId));
}

/** Groups lines by vendor (cart drawer/page sections), preserving first-seen order. */
export function groupByVendor(items: CartLine[]) {
  const groups = new Map<string, { vendor: CartLine['product']['vendor']; items: CartLine[] }>();
  for (const it of items) {
    const key = it.product.vendor.id;
    if (!groups.has(key)) groups.set(key, { vendor: it.product.vendor, items: [] });
    groups.get(key)!.items.push(it);
  }
  return [...groups.values()];
}
