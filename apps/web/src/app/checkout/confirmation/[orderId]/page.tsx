'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { use, useEffect, useRef, useState } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { AddressBlock, PackageCard, Totals, packagesOf } from '@/components/orders/order-parts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ordersApi } from '@/lib/api/endpoints';
import { useAuth } from '@/lib/auth/hooks';
import { qk } from '@/lib/query-client';
import { firstName } from '@/lib/utils';

function Confirmation({ orderId }: { orderId: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const started = useRef(Date.now());
  const [timedOut, setTimedOut] = useState(false);
  const { data: o, isLoading, isError } = useQuery({
    queryKey: qk.order(orderId),
    queryFn: () => ordersApi.get(orderId),
    // Webhook lag: poll every 2s for up to 30s while awaiting payment.
    refetchInterval: (q) => {
      if (q.state.data?.status !== 'PENDING_PAYMENT') return false;
      if (Date.now() - started.current > 30_000) {
        setTimedOut(true);
        return false;
      }
      return 2000;
    },
  });
  useEffect(() => {
    void qc.invalidateQueries({ queryKey: qk.cart });
  }, [qc]);
  const h1Ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => h1Ref.current?.focus(), []);

  return (
    <div className="mx-auto max-w-narrow">
      <div className="text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-pill bg-success-subtle text-success-text">
          <CheckCircle2 className="size-9" aria-hidden="true" />
        </span>
        <h1 ref={h1Ref} tabIndex={-1} className="mt-4 text-display-md font-medium focus:outline-none">
          Thank you{user?.name ? `, ${firstName(user.name)}` : ''}! Your order is confirmed.
        </h1>
        {isLoading ? (
          <Skeleton className="mx-auto mt-3 h-4 w-64" />
        ) : o ? (
          <p className="mt-2 text-fg-muted">
            Order #{o.number} · Confirmation sent to {user?.email}
          </p>
        ) : null}
      </div>
      {isError ? (
        <Alert variant="warning" className="mt-6">
          We couldn&apos;t load your order details right now. You&apos;ll find the order in{' '}
          <Link href="/account/orders" className="underline">
            your orders
          </Link>
          .
        </Alert>
      ) : null}
      {o?.status === 'PENDING_PAYMENT' ? (
        <Alert variant="info" className="mt-6" live>
          {timedOut ? 'Your payment is still being confirmed. We will email you as soon as it clears.' : 'Confirming your payment… this usually takes a few seconds.'}
        </Alert>
      ) : null}
      <Card className="mt-8">
        <h2 className="font-sans text-base font-semibold">What happens next</h2>
        <ol className="mt-3 grid gap-3 text-sm text-fg-muted md:grid-cols-3">
          <li>
            <span className="font-semibold text-fg">1.</span> Growers pack your items (1–2 days)
          </li>
          <li>
            <span className="font-semibold text-fg">2.</span> Each package ships separately with tracking
          </li>
          <li>
            <span className="font-semibold text-fg">3.</span> Delivered — leave a review!
          </li>
        </ol>
      </Card>
      {o ? (
        <div className="mt-6 space-y-4">
          {packagesOf(o).map((vo, i, arr) => (
            <PackageCard key={vo.id} vo={vo} index={i} count={arr.length} />
          ))}
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <h2 className="font-sans text-base font-semibold">Shipping address</h2>
              <div className="mt-2">
                <AddressBlock address={o.shippingAddress} />
              </div>
            </Card>
            <Card>
              <h2 className="mb-3 font-sans text-base font-semibold">Totals</h2>
              <Totals o={o} />
            </Card>
          </div>
        </div>
      ) : null}
      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Button asChild>
          <Link href={`/account/orders/${orderId}`}>View order</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/shop">Continue shopping</Link>
        </Button>
      </div>
    </div>
  );
}

export default function ConfirmationPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = use(params);
  return (
    <RequireAuth>
      <Confirmation orderId={orderId} />
    </RequireAuth>
  );
}
