'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { use, useState } from 'react';
import { AddressBlock, PackageCard, Totals, packagesOf } from '@/components/orders/order-parts';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/modal';
import { PDPSkeleton } from '@/components/ui/skeleton';
import { ordersApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import { formatDate, formatPrice } from '@/lib/format';
import { qk } from '@/lib/query-client';
import { orderStatus } from '@/lib/status';
import { toast } from '@/lib/toast';

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const { data: o, isLoading, isError, refetch } = useQuery({ queryKey: qk.order(id), queryFn: () => ordersApi.get(id) });
  const cancel = useMutation({
    mutationFn: () => ordersApi.cancel(id),
    onSuccess: () => {
      setConfirm(false);
      toast.success(`Order #${o?.number} cancelled`, { body: 'Your refund is on its way.' });
      void qc.invalidateQueries({ queryKey: qk.order(id) });
      void qc.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (e) => toast.error("Couldn't cancel order", { body: errorMessage(e) }),
  });

  if (isLoading) return <PDPSkeleton />;
  if (isError || !o)
    return (
      <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
        Couldn&apos;t load this order.
      </Alert>
    );
  const pkgs = packagesOf(o);
  const shipped = pkgs.some((p) => p.status === 'SHIPPED' || p.status === 'DELIVERED');
  const canCancel = !shipped && (o.status === 'PAID' || o.status === 'PENDING_PAYMENT');

  return (
    <div>
      <Link href="/account/orders" className="inline-flex min-h-touch items-center gap-1 text-sm text-fg-muted hover:text-fg">
        <ChevronLeft className="size-4" aria-hidden="true" /> Orders
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-display-sm font-medium">Order #{o.number}</h1>
        <StatusBadge entry={orderStatus[o.status]} />
      </div>
      <p className="mt-1 text-sm text-fg-muted">Placed {formatDate(o.createdAt)}</p>
      {o.status === 'REFUNDED' ? (
        <Alert variant="info" className="mt-4">
          Refunded {formatPrice(o.totalCents)}
          {o.refundedAt ? ` on ${formatDate(o.refundedAt)}` : ''}. Refunds usually appear within 5–10 business days.
        </Alert>
      ) : null}
      {o.status === 'PENDING_PAYMENT' ? (
        <Alert variant="warning" className="mt-4">
          We&apos;re still waiting for payment on this order.
        </Alert>
      ) : null}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {pkgs.map((vo, i) => (
            <PackageCard
              key={vo.id}
              vo={vo}
              index={i}
              count={pkgs.length}
              itemAction={(it) =>
                vo.status === 'DELIVERED' && (it.productSlug ?? it.product?.slug) ? (
                  <Button asChild variant="link" size="sm">
                    <Link href={`/products/${it.productSlug ?? it.product?.slug}#reviews`}>Write a review</Link>
                  </Button>
                ) : null
              }
            />
          ))}
        </div>
        <div className="space-y-4">
          <Card>
            <h2 className="font-sans text-base font-semibold">Shipping address</h2>
            <div className="mt-2">
              <AddressBlock address={o.shippingAddress} />
            </div>
          </Card>
          <Card>
            <h2 className="mb-3 font-sans text-base font-semibold">Summary</h2>
            <Totals o={o} />
            {o.couponCode ? <p className="mt-2 text-xs text-fg-muted">Coupon {o.couponCode}</p> : null}
          </Card>
          {canCancel ? (
            <Button variant="danger-ghost" block onClick={() => setConfirm(true)}>
              Cancel order
            </Button>
          ) : null}
          <p className="text-sm text-fg-muted">
            Need help with this order?{' '}
            <a href="mailto:support@olivia.market" className="text-link underline underline-offset-4">
              Contact support
            </a>
          </p>
        </div>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Cancel order #${o.number}?`}
        description={`All items will be cancelled and you'll be refunded ${formatPrice(o.totalCents)}. This can't be undone.`}
        cancelLabel="Keep order"
        confirmLabel="Cancel order"
        loading={cancel.isPending}
        onConfirm={() => cancel.mutate()}
      />
    </div>
  );
}
