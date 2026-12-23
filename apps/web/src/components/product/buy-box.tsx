'use client';

import { useQuery } from '@tanstack/react-query';
import { Check, CheckCircle2, ChevronDown, Heart, MapPin, Truck, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { PriceTag } from '@/components/ui/price-tag';
import { QuantityStepper } from '@/components/ui/quantity-stepper';
import { RatingStars } from '@/components/ui/rating-stars';
import { SmartImage } from '@/components/ui/smart-image';
import { catalogApi } from '@/lib/api/endpoints';
import type { ProductDetail, Variant } from '@/lib/api/types';
import { useAddToCart } from '@/lib/cart/hooks';
import { formatDate, formatPrice } from '@/lib/format';
import { qk } from '@/lib/query-client';
import { countryName } from '@/lib/status';
import { cn } from '@/lib/utils';
import { useIsWishlisted, useToggleWishlist } from '@/lib/wishlist';
import { useHydrated } from '@/lib/use-hydrated';

function StockLine({ v }: { v?: Variant }) {
  if (!v) return null;
  if (v.stock <= 0)
    return (
      <p className="flex items-center gap-1.5 text-sm text-danger-text">
        <XCircle className="size-4" aria-hidden="true" /> Sold out
      </p>
    );
  return (
    <p className={cn('flex items-center gap-1.5 text-sm', v.stock <= 5 ? 'text-warning-text' : 'text-success-text')}>
      <CheckCircle2 className="size-4" aria-hidden="true" />
      {v.stock <= 5 ? `Only ${v.stock} left` : 'In stock'}
    </p>
  );
}

export function BuyBox({ initial, fetchedAt }: { initial: ProductDetail; fetchedAt: number }) {
  const hydrated = useHydrated();
  // ISR HTML may be minutes old: refresh price/stock on the client (staleTime 30s).
  const { data: product = initial } = useQuery({
    queryKey: qk.product(initial.slug),
    queryFn: () => catalogApi.product(initial.slug),
    initialData: initial,
    initialDataUpdatedAt: fetchedAt,
    staleTime: 30_000,
  });
  const variants = useMemo(() => product.variants.filter((v) => v.isActive !== false), [product.variants]);
  const firstInStock = variants.find((v) => v.stock > 0) ?? variants[0];
  const [variantId, setVariantId] = useState<string | undefined>(firstInStock?.id);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [stickyVisible, setStickyVisible] = useState(false);
  const ctaRef = useRef<HTMLDivElement>(null);
  const add = useAddToCart();
  const wishlisted = useIsWishlisted(product.id);
  const toggleWish = useToggleWishlist();

  // ?variant=<sku> deep link (read once on mount; ISR page doesn't read searchParams on the server).
  useEffect(() => {
    const sku = new URLSearchParams(window.location.search).get('variant');
    const v = sku ? variants.find((x) => x.sku === sku) : undefined;
    if (v) setVariantId(v.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const variant = variants.find((v) => v.id === variantId) ?? firstInStock;
  const maxQty = Math.max(1, Math.min(99, variant?.stock ?? 1));
  useEffect(() => {
    if (qty > maxQty) setQty(maxQty);
  }, [qty, maxQty]);

  const pick = (v: Variant) => {
    setVariantId(v.id);
    const url = new URL(window.location.href);
    url.searchParams.set('variant', v.sku);
    window.history.replaceState(window.history.state, '', url.toString());
  };

  useEffect(() => {
    const el = ctaRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setStickyVisible(!e!.isIntersecting && e!.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const soldOut = !variant || variant.stock <= 0;
  const onAdd = () => {
    if (!variant || soldOut) return;
    add.mutate(
      {
        variant,
        product: { id: product.id, title: product.title, slug: product.slug, imageUrl: product.images[0]?.url, vendor: product.vendor },
        quantity: qty,
      },
      {
        onSuccess: () => {
          setAdded(true);
          setTimeout(() => setAdded(false), 1500);
        },
      },
    );
  };
  const priceDelta = (v: Variant) => (variant && v.priceCents !== variant.priceCents ? ` · ${formatPrice(v.priceCents)}` : '');

  const cta = (sticky = false) =>
    soldOut ? (
      <Button size="lg" block disabled>
        Sold out
      </Button>
    ) : (
      <Button size="lg" block onClick={onAdd} disabled={!hydrated} loading={add.isPending && !sticky} className={sticky ? 'h-11' : undefined}>
        {added ? (
          <>
            <Check className="size-5" aria-hidden="true" /> Added
          </>
        ) : sticky ? (
          'Add to cart'
        ) : (
          `Add to cart — ${formatPrice((variant?.priceCents ?? 0) * qty)}`
        )}
      </Button>
    );

  return (
    <div className="space-y-5">
      <div>
        <Link href={`/store/${product.vendor.slug}`} className="text-xs font-semibold uppercase tracking-[0.12em] text-fg-muted hover:text-fg">
          {product.vendor.name} <span aria-hidden="true">✓</span>
        </Link>
        <h1 className="mt-2 text-display-sm font-medium text-fg">{product.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
          <RatingStars value={product.ratingAvg} count={product.ratingCount} size="md" countHref="#reviews" />
          {product.origin ? (
            <span className="flex items-center gap-1">
              <MapPin className="size-4" aria-hidden="true" /> {product.origin}
            </span>
          ) : null}
        </div>
      </div>

      <div>
        <PriceTag priceCents={variant?.priceCents ?? product.priceCents} compareAtCents={variant?.compareAtCents ?? product.compareAtCents} size="lg" showBadge />
        <p className="mt-1 text-xs text-fg-muted">Taxes and shipping calculated at checkout · Ships in 2–3 business days</p>
      </div>

      {variants.length > 1 ? (
        <fieldset>
          <legend className="text-sm font-medium text-fg">Size</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {variants.map((v) => {
              const out = v.stock <= 0;
              const checked = v.id === variant?.id;
              return (
                <label
                  key={v.id}
                  className={cn(
                    'relative inline-flex h-11 cursor-pointer items-center rounded-pill border border-line-strong px-4 text-sm text-fg has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2',
                    checked && 'border-primary bg-primary-subtle text-primary-subtle-fg ring-1 ring-primary',
                    out && 'text-fg-subtle line-through',
                  )}
                >
                  <input type="radio" name="variant" value={v.id} checked={checked} onChange={() => pick(v)} className="absolute inset-0 cursor-pointer opacity-0" />
                  {v.name}
                  {out ? <span className="sr-only"> (sold out)</span> : null}
                  <span className="no-underline">{priceDelta(v)}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : variant ? (
        <p className="text-sm text-fg-muted">
          Size: <span className="font-medium text-fg">{variant.name}</span>
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-4">
        <QuantityStepper value={qty} onChange={setQty} max={maxQty} />
        <StockLine v={variant} />
      </div>

      <div ref={ctaRef} className="space-y-3">
        {cta()}
        <Button variant="secondary" block onClick={() => toggleWish(product, !wishlisted)} aria-pressed={wishlisted}>
          <Heart className={cn('size-4', wishlisted && 'fill-sale-text text-sale-text')} aria-hidden="true" />
          {wishlisted ? 'Saved to wishlist' : 'Save to wishlist'}
        </Button>
      </div>

      <div className="rounded-lg border border-line bg-surface p-4">
        <div className="flex items-center gap-3">
          <span className="relative size-12 shrink-0 overflow-hidden rounded-pill bg-primary-subtle">
            <SmartImage src={product.vendor.logoUrl} alt="" fill sizes="48px" className="object-cover" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-fg">{product.vendor.name}</p>
            <p className="text-xs text-fg-muted">
              {[countryName(product.vendor.country), product.vendor.createdAt ? `Since ${formatDate(product.vendor.createdAt).split(', ')[1] ?? ''}` : null]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {product.vendor.ratingCount ? <RatingStars value={product.vendor.ratingAvg ?? 0} count={product.vendor.ratingCount} /> : null}
          </div>
          <Button asChild variant="secondary" size="sm">
            <Link href={`/store/${product.vendor.slug}`}>Visit store</Link>
          </Button>
        </div>
      </div>

      <details className="group border-b border-line">
        <summary className="flex h-12 cursor-pointer list-none items-center justify-between text-sm font-medium text-fg [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <Truck className="size-4" aria-hidden="true" /> Shipping & returns
          </span>
          <ChevronDown className="size-4 transition-transform duration-base group-open:rotate-180" aria-hidden="true" />
        </summary>
        <p className="pb-4 text-sm text-fg-muted">
          Each grower ships their own items with tracking. Unopened items can be returned within 30 days; damaged in transit? Contact the grower and
          we&apos;ll make it right.
        </p>
      </details>

      {stickyVisible ? (
        <div className="fixed inset-x-0 bottom-0 z-sticky border-t border-line bg-surface-raised px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-lg lg:hidden">
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 truncate text-sm">
              <span className="font-semibold tabular-nums">{formatPrice(variant?.priceCents)}</span>
              {variant ? <span className="text-fg-muted"> · {variant.name}</span> : null}
            </p>
            <div className="w-40">{cta(true)}</div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
