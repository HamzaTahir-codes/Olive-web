'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Lock, ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { CartLineSkeleton } from '@/components/ui/skeleton';
import { addressApi } from '@/lib/api/endpoints';
import { useAuthStore } from '@/lib/auth/store';
import { useCart } from '@/lib/cart/hooks';
import { groupByVendor } from '@/lib/cart/logic';
import { useCartUi } from '@/lib/cart/ui-store';
import { formatPrice } from '@/lib/format';
import { qk } from '@/lib/query-client';
import { CartLineItem } from './cart-line';
import { CheckoutLink } from './checkout-link';

export function CartDrawer() {
  const open = useCartUi((s) => s.drawerOpen);
  const setOpen = useCartUi((s) => s.setDrawerOpen);
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: cart, isLoading } = useCart();

  useEffect(() => {
    setOpen(false);
  }, [pathname, setOpen]);

  useEffect(() => {
    if (!open) return;
    router.prefetch('/checkout');
    if (useAuthStore.getState().status === 'authenticated')
      void qc.prefetchQuery({ queryKey: qk.addresses, queryFn: addressApi.list, staleTime: 60_000 });
  }, [open, router, qc]);

  const count = cart?.itemCount ?? 0;
  const close = () => setOpen(false);

  return (
    <Drawer
      open={open}
      onOpenChange={setOpen}
      title={`Your cart${count ? ` (${count})` : ''}`}
      footer={
        count > 0 ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-base">
              <span className="font-medium text-fg">Subtotal</span>
              <span className="font-semibold tabular-nums text-fg">{formatPrice(cart?.subtotalCents)}</span>
            </div>
            <p className="text-xs text-fg-muted">Shipping & taxes calculated at checkout. Items ship separately from each grower.</p>
            <Button asChild size="lg" block>
              <CheckoutLink />
            </Button>
            <div className="flex items-center justify-between">
              <Button asChild variant="secondary">
                <Link href="/cart">View cart</Link>
              </Button>
              <button type="button" onClick={close} className="min-h-touch text-sm font-medium text-link underline underline-offset-4">
                Continue shopping
              </button>
            </div>
            <p className="flex items-center justify-center gap-1 text-xs text-fg-muted">
              <Lock className="size-3" aria-hidden="true" /> Secure payment by Stripe
            </p>
          </div>
        ) : null
      }
    >
      {isLoading ? (
        <>
          <CartLineSkeleton />
          <CartLineSkeleton />
        </>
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
        <div className="space-y-4">
          {groupByVendor(cart!.items).map((g) => (
            <section key={g.vendor.id} aria-label={`Sold by ${g.vendor.name}`}>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-fg-muted">Sold by {g.vendor.name}</p>
              <ul className="divide-y divide-line">
                {g.items.map((l) => (
                  <CartLineItem key={l.id} line={l} compact onNavigate={close} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Drawer>
  );
}
