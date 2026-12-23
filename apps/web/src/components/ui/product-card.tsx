'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Heart, MapPin, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import { media } from '@olivia/design-tokens';
import { catalogApi } from '@/lib/api/endpoints';
import type { ProductCardData } from '@/lib/api/types';
import { useAddToCart } from '@/lib/cart/hooks';
import { discountPercent, isOnSale } from '@/lib/format';
import { qk } from '@/lib/query-client';
import { cn } from '@/lib/utils';
import { useIsWishlisted, useToggleWishlist } from '@/lib/wishlist';
import { Badge } from './badge';
import { PriceTag } from './price-tag';
import { RatingStars } from './rating-stars';
import { SmartImage } from './smart-image';

export const productHref = (slug: string) => `/products/${slug}`;

function saveData(): boolean {
  if (typeof navigator === 'undefined') return false;
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!c && (c.saveData === true || c.effectiveType === '2g' || c.effectiveType === 'slow-2g');
}

export interface ProductCardProps {
  product: ProductCardData;
  priority?: boolean;
  headingLevel?: 'h2' | 'h3';
  className?: string;
}

export function ProductCard({ product, priority = false, headingLevel = 'h3', className }: ProductCardProps) {
  const H = headingLevel;
  const router = useRouter();
  const qc = useQueryClient();
  const add = useAddToCart();
  const wishlisted = useIsWishlisted(product.id);
  const toggleWish = useToggleWishlist();
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const href = productHref(product.slug);
  const sale = isOnSale(product.priceCents, product.compareAtCents);
  const soldOut = !product.inStock;
  const img = product.imageUrl ?? product.images?.[0]?.url;
  const img2 = product.images?.[1]?.url;
  const multiPrice =
    (product.variantCount ?? 1) > 1 &&
    (!product.variants || new Set(product.variants.map((v) => v.priceCents)).size > 1);

  const prefetch = () => {
    if (saveData()) return;
    hoverTimer.current = setTimeout(() => {
      router.prefetch(href);
      void qc.prefetchQuery({ queryKey: qk.product(product.slug), queryFn: () => catalogApi.product(product.slug), staleTime: 30_000 });
    }, 100);
  };
  const cancelPrefetch = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
  };

  const quickAdd = () => {
    if ((product.variantCount ?? 1) === 1 && product.defaultVariantId) {
      add.mutate({
        variant: { id: product.defaultVariantId, name: product.variants?.[0]?.name ?? 'Default', priceCents: product.priceCents, stock: 99 },
        product: { id: product.id, title: product.title, slug: product.slug, imageUrl: img, vendor: product.vendor },
        quantity: 1,
      });
    } else {
      router.push(href);
    }
  };

  return (
    <article
      className={cn('group relative flex flex-col', className)}
      onMouseEnter={prefetch}
      onMouseLeave={cancelPrefetch}
      onFocus={prefetch}
      onTouchStart={prefetch}
    >
      <div className={cn('relative aspect-product overflow-hidden rounded-lg bg-surface-sunken', soldOut && 'opacity-60')}>
        <Link href={href} tabIndex={-1} aria-hidden="true" className="absolute inset-0">
          {img ? (
            <SmartImage
              src={img}
              alt=""
              fill
              sizes={media.sizes.productCardGrid}
              priority={priority}
              className="object-cover transition-opacity duration-base"
            />
          ) : null}
          {img2 ? (
            <SmartImage
              src={img2}
              alt=""
              fill
              sizes={media.sizes.productCardGrid}
              className="hidden object-cover opacity-0 transition-opacity duration-slow lg:block motion-safe:group-hover:opacity-100"
            />
          ) : null}
        </Link>
        <div className="pointer-events-none absolute left-2 top-2 flex flex-col items-start gap-1">
          {soldOut ? (
            <Badge variant="danger" uppercase>
              Sold out
            </Badge>
          ) : sale ? (
            <Badge variant="sale" uppercase>
              <span className="sr-only">Sale </span>−{discountPercent(product.priceCents, product.compareAtCents)}%
            </Badge>
          ) : null}
          {product.tags?.includes('gift') ? <Badge variant="accent" uppercase>Gift idea</Badge> : null}
        </div>
        <button
          type="button"
          onClick={() => toggleWish(product, !wishlisted)}
          aria-pressed={wishlisted}
          aria-label={wishlisted ? `Remove ${product.title} from wishlist` : `Save ${product.title} to wishlist`}
          className="absolute right-1 top-1 z-raised inline-flex size-11 items-center justify-center rounded-pill text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex size-8 items-center justify-center rounded-pill bg-surface/90 shadow-sm">
            <Heart className={cn('size-4', wishlisted && 'fill-sale-text text-sale-text')} aria-hidden="true" />
          </span>
        </button>
        {!soldOut ? (
          <button
            type="button"
            onClick={quickAdd}
            aria-label={`Quick add ${product.title} to cart`}
            className="absolute bottom-2 right-2 z-raised inline-flex size-11 items-center justify-center rounded-pill bg-surface/95 text-fg shadow-md transition-opacity focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-10 lg:w-auto lg:gap-1 lg:px-3 lg:text-sm lg:font-medium lg:opacity-0 lg:group-hover:opacity-100"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span className="hidden lg:inline">Quick add</span>
          </button>
        ) : null}
      </div>
      <div className="mt-3 flex flex-1 flex-col gap-1">
        <Link
          href={`/store/${product.vendor.slug}`}
          className="relative z-raised self-start text-xs font-semibold uppercase tracking-[0.12em] text-fg-muted hover:text-fg"
        >
          {product.vendor.name}
        </Link>
        <Link href={href} className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <H className="line-clamp-2 font-sans text-sm font-medium text-fg md:text-base">{product.title}</H>
        </Link>
        {product.origin ? (
          <p className="flex items-center gap-1 text-xs text-fg-muted">
            <MapPin className="size-3" aria-hidden="true" />
            {product.origin}
          </p>
        ) : null}
        <RatingStars value={product.ratingAvg} count={product.ratingCount} />
        <PriceTag priceCents={product.priceCents} compareAtCents={product.compareAtCents} from={multiPrice} className="mt-auto pt-1" />
      </div>
    </article>
  );
}

/** Compact horizontal variant (search suggest, recently viewed). */
export function ProductCardCompact({ product }: { product: Pick<ProductCardData, 'slug' | 'title' | 'imageUrl' | 'priceCents' | 'compareAtCents'> }) {
  return (
    <Link href={productHref(product.slug)} className="flex items-center gap-3 rounded-md p-2 hover:bg-surface-sunken">
      <span className="relative size-20 shrink-0 overflow-hidden rounded-md bg-surface-sunken">
        <SmartImage src={product.imageUrl} alt="" fill sizes="80px" className="object-cover" />
      </span>
      <span className="min-w-0">
        <span className="line-clamp-2 text-sm font-medium text-fg">{product.title}</span>
        <PriceTag priceCents={product.priceCents} compareAtCents={product.compareAtCents} />
      </span>
    </Link>
  );
}
