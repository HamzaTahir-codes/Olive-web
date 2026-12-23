'use client';

import {
  Boxes,
  LayoutDashboard,
  MessageSquare,
  Package,
  Settings,
  ShoppingCart,
  Ticket,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Forbidden, RequireAuth } from '@/components/auth/require-auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { vendorApi } from '@/lib/api/endpoints';
import { isApiError } from '@/lib/api/client';
import { useVendorMe } from '@/lib/vendor';
import { DashboardShell, type NavItem } from './shell';

function VendorBanner() {
  const { data: v } = useVendorMe();
  if (!v) return null;
  const wrap = (node: ReactNode) => <div className="border-b border-line px-4 py-3 md:px-6">{node}</div>;
  if (v.status === 'PENDING')
    return wrap(
      <Alert variant="warning" title="Your store is under review.">
        You can prepare products; they&apos;ll go live after approval.
      </Alert>,
    );
  if (v.status === 'SUSPENDED')
    return wrap(
      <Alert variant="danger" title="Your store is suspended. Products are hidden." action={<Button asChild variant="secondary" size="sm"><a href="mailto:support@olivia.market">Contact support</a></Button>} />,
    );
  if (v.status === 'REJECTED')
    return wrap(
      <Alert variant="danger" title="Your application wasn't approved." action={<Button asChild variant="secondary" size="sm"><Link href="/sell/status">See details</Link></Button>} />,
    );
  if (!v.payoutsEnabled)
    return wrap(
      <Alert variant="info" action={<Button asChild variant="secondary" size="sm"><Link href="/vendor/payouts">Finish setup</Link></Button>}>
        Connect Stripe to receive payouts.
      </Alert>,
    );
  return null;
}

function VendorShell({ children }: { children: ReactNode }) {
  const me = useVendorMe();
  const newOrders = useQuery({
    queryKey: ['vendor', 'orders', 'count', 'PENDING'],
    queryFn: () => vendorApi.orders({ status: 'PENDING', limit: 1 }),
    enabled: me.isSuccess,
    staleTime: 60_000,
  });
  if (me.isLoading)
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner className="size-8 text-primary" label="Loading your store…" />
      </div>
    );
  if (me.isError && isApiError(me.error) && (me.error.status === 404 || me.error.status === 403))
    return (
      <div className="mx-auto max-w-md py-24 text-center">
        <h1 className="text-display-sm font-medium">You don&apos;t have a store yet</h1>
        <p className="mt-2 text-fg-muted">Apply to sell on Olivia Market — it takes a few minutes.</p>
        <Button asChild className="mt-6">
          <Link href="/sell/apply">Open a store</Link>
        </Button>
      </div>
    );
  const items: NavItem[] = [
    { label: 'Overview', href: '/vendor', icon: LayoutDashboard, exact: true },
    { label: 'Products', href: '/vendor/products', icon: Package },
    { label: 'Inventory', href: '/vendor/inventory', icon: Boxes },
    { label: 'Orders', href: '/vendor/orders', icon: ShoppingCart, count: newOrders.data?.meta.total },
    { label: 'Coupons', href: '/vendor/coupons', icon: Ticket },
    { label: 'Payouts', href: '/vendor/payouts', icon: Wallet },
    { label: 'Reviews', href: '/vendor/reviews', icon: MessageSquare },
    { label: 'Settings', href: '/vendor/settings', icon: Settings },
  ];
  return (
    <DashboardShell area="Vendor" items={items} banner={<VendorBanner />} footerLink={me.data ? { label: 'View store', href: `/store/${me.data.slug}` } : undefined}>
      {children}
    </DashboardShell>
  );
}

export function VendorFrame({ children }: { children: ReactNode }) {
  return (
    <RequireAuth roles={['VENDOR', 'ADMIN']} fallback={<div className="flex min-h-dvh items-center justify-center"><Spinner className="size-8 text-primary" label="Checking your session…" /></div>}>
      <VendorShell>{children}</VendorShell>
    </RequireAuth>
  );
}

export { Forbidden };
