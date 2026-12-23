'use client';

import { Lock, ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { CartLineSkeleton } from '@/components/ui/skeleton';
import { useCart } from '@/lib/cart/hooks';
import { groupByVendor } from '@/lib/cart/logic';
import { formatPrice, pluralize } from '@/lib/format';
import { CartLineItem } from './cart-line';
import { CheckoutLink } from './checkout-link';

export function CartPageView() {
  const { data: cart, isLoading } = useCart();
  const count = cart?.itemCount ?? 0;
  return (
    <div className="mx-auto max-w-content px-4 py-8 pb-28 md:px-6 lg:px-8 lg:pb-8">
      <h1 className="text-display-md font-medium">
        Your cart{count ? <span className="font-sans text-xl text-fg-muted"> ({pluralize(count, 'item')})</span> : null}
      </h1>
      {isLoading ? (
        <div className="mt-6 max-w-2xl">
          <CartLineSkeleton />
          <CartLineSkeleton />
        </div>
      ) : count === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="Your cart is empty"
          description="Fresh harvests are waiting. Start with our growers' favorites."
          action={
            <Button asChild>
              <Link href="/shop?sort=rating">Shop bestsellers</Link>
            </Button>
          }
          secondary={
            <Button asChild variant="secondary">
              <Link href="/shop">Browse categories</Link>
            </Button>
          }
        />
      ) : (
        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            {groupByVendor(cart!.items).map((g) => (
              <section key={g.vendor.id} aria-labelledby={`v-${g.vendor.id}`} className="rounded-lg border border-line bg-surface px-4 md:px-6">
                <h2 id={`v-${g.vendor.id}`} className="flex items-center justify-between border-b border-line py-3 font-sans text-sm font-semibold">
                  <Link href={`/store/${g.vendor.slug}`} className="hover:underline">
                    {g.vendor.name}
                  </Link>
                  <span className="text-xs font-normal text-fg-muted">Ships in 2–3 days</span>
                </h2>
                <ul className="divide-y divide-line">
                  {g.items.map((l) => (
                    <CartLineItem key={l.id} line={l} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <aside aria-labelledby="summary-h" className="lg:col-span-4">
            <div className="rounded-lg border border-line bg-surface p-6 lg:sticky lg:top-[calc(theme(spacing.header)+4rem)]">
              <h2 id="summary-h" className="font-sans text-lg font-semibold">
                Order summary
              </h2>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-fg-muted">Subtotal</dt>
                  <dd className="tabular-nums">{formatPrice(cart!.subtotalCents)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-fg-muted">Shipping</dt>
                  <dd className="text-fg-muted">At checkout</dd>
                </div>
                <div className="flex justify-between border-t border-line pt-3 text-base font-semibold">
                  <dt>Estimated total</dt>
                  <dd className="tabular-nums">{formatPrice(cart!.subtotalCents)}</dd>
                </div>
              </dl>
              <p className="mt-2 text-xs text-fg-muted">Have a coupon? Add it at checkout. Items ship separately from each grower.</p>
              <Button asChild size="lg" block className="mt-4 hidden lg:inline-flex">
                <CheckoutLink />
              </Button>
              <p className="mt-3 flex items-center justify-center gap-1 text-xs text-fg-muted">
                <Lock className="size-3" aria-hidden="true" /> Secure payment by Stripe
              </p>
            </div>
          </aside>
          <div className="fixed inset-x-0 bottom-0 z-sticky border-t border-line bg-surface-raised px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-lg lg:hidden">
            <div className="flex items-center gap-4">
              <p className="flex-1 text-sm">
                Total <span className="font-semibold tabular-nums">{formatPrice(cart!.subtotalCents)}</span>
              </p>
              <Button asChild>
                <CheckoutLink />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
