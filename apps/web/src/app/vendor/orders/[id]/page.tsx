'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Printer } from 'lucide-react';
import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { AddressBlock, ItemRow, PackageTimeline, Tracking } from '@/components/orders/order-parts';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/field';
import { ConfirmDialog } from '@/components/ui/modal';
import { PDPSkeleton } from '@/components/ui/skeleton';
import { vendorApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import type { VendorOrderStatus } from '@/lib/api/types';
import { formatDate, formatPrice } from '@/lib/format';
import { CARRIERS, vendorOrderStatus } from '@/lib/status';
import { toast } from '@/lib/toast';

export default function VendorOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const { data: vo, isLoading, isError, refetch } = useQuery({ queryKey: ['vendor', 'order', id], queryFn: () => vendorApi.order(id) });
  const [carrier, setCarrier] = useState('');
  const [tracking, setTracking] = useState('');
  const [editTracking, setEditTracking] = useState(false);
  const [errors, setErrors] = useState<{ carrier?: string; tracking?: string }>({});
  const [cancelOpen, setCancelOpen] = useState(false);
  useEffect(() => {
    if (vo) {
      setCarrier(vo.carrier ?? '');
      setTracking(vo.trackingNumber ?? '');
    }
  }, [vo]);

  const update = useMutation({
    mutationFn: (body: { status?: VendorOrderStatus; trackingNumber?: string; carrier?: string }) => vendorApi.updateOrder(id, body),
    onSuccess: (_r, body) => {
      setCancelOpen(false);
      setEditTracking(false);
      if (body.status === 'SHIPPED') toast.success('Marked as shipped. The customer has been emailed.');
      else if (body.status === 'CANCELLED') toast.info('Package cancelled.');
      else toast.success('Order updated.');
      void qc.invalidateQueries({ queryKey: ['vendor', 'order', id] });
      void qc.invalidateQueries({ queryKey: ['vendor', 'orders'] });
    },
    onError: (e) => toast.error("Couldn't save changes", { body: errorMessage(e) }),
  });

  const ship = () => {
    const e: typeof errors = {};
    if (!carrier) e.carrier = 'Choose a carrier.';
    if (!tracking.trim()) e.tracking = 'Add a tracking number so the customer can follow their package.';
    setErrors(e);
    if (Object.keys(e).length) return;
    update.mutate({ status: vo?.status === 'SHIPPED' ? undefined : 'SHIPPED', carrier, trackingNumber: tracking.trim() });
  };

  if (isLoading) return <PDPSkeleton />;
  if (isError || !vo)
    return (
      <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
        Couldn&apos;t load this order.
      </Alert>
    );
  const number = vo.order?.number ?? vo.id.slice(-8);
  const commission = vo.commissionCents ?? 0;
  const pct = vo.subtotalCents ? Math.round((commission / vo.subtotalCents) * 1000) / 10 : 10;
  const canShip = vo.status === 'PENDING' || vo.status === 'PROCESSING';
  const showTrackingForm = canShip || editTracking;

  return (
    <div className="space-y-6 print:space-y-2">
      <Link href="/vendor/orders" className="inline-flex min-h-touch items-center gap-1 text-sm text-fg-muted hover:text-fg print:hidden">
        <ChevronLeft className="size-4" aria-hidden="true" /> Orders
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-medium">Order #{number}</h1>
        <StatusBadge entry={vendorOrderStatus[vo.status]} />
      </div>
      <p className="text-sm text-fg-muted">Placed {formatDate(vo.order?.createdAt ?? vo.createdAt)}</p>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Items" />
          <ul className="divide-y divide-line">
            {vo.items.map((it) => (
              <ItemRow key={it.id} it={it} />
            ))}
          </ul>
          <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-fg-muted">Subtotal</dt>
              <dd className="tabular-nums">{formatPrice(vo.subtotalCents)}</dd>
            </div>
            {vo.discountCents ? (
              <div className="flex justify-between">
                <dt className="text-fg-muted">Discount</dt>
                <dd className="tabular-nums">−{formatPrice(vo.discountCents)}</dd>
              </div>
            ) : null}
            {vo.shippingCents ? (
              <div className="flex justify-between">
                <dt className="text-fg-muted">Shipping collected</dt>
                <dd className="tabular-nums">{formatPrice(vo.shippingCents)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between">
              <dt className="text-fg-muted">Commission ({pct}%)</dt>
              <dd className="tabular-nums">−{formatPrice(commission)}</dd>
            </div>
            <div className="flex justify-between text-base font-semibold">
              <dt>Your payout</dt>
              <dd className="tabular-nums">{formatPrice(vo.payoutCents ?? vo.subtotalCents - commission)}</dd>
            </div>
          </dl>
        </Card>
        <Card className="print:hidden">
          <CardHeader title="Fulfillment" />
          <PackageTimeline status={vo.status} />
          <div className="mt-4 space-y-4">
            {vo.status === 'SHIPPED' || vo.status === 'DELIVERED' ? (
              <div className="flex flex-wrap items-center gap-2">
                <Tracking carrier={vo.carrier} number={vo.trackingNumber} />
                {vo.status === 'SHIPPED' && !editTracking ? (
                  <Button variant="link" size="sm" onClick={() => setEditTracking(true)}>
                    Edit tracking
                  </Button>
                ) : null}
              </div>
            ) : null}
            {showTrackingForm ? (
              <>
                <Select label="Carrier" value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="Choose a carrier" options={CARRIERS.map((c) => ({ value: c, label: c }))} error={errors.carrier} required />
                <Input label="Tracking number" value={tracking} onChange={(e) => setTracking(e.target.value)} error={errors.tracking} required className="font-mono" />
                <Button block onClick={ship} loading={update.isPending}>
                  {editTracking ? 'Save tracking' : 'Mark as shipped'}
                </Button>
              </>
            ) : null}
            {vo.status === 'PENDING' ? (
              <Button variant="secondary" block onClick={() => update.mutate({ status: 'PROCESSING' })} disabled={update.isPending}>
                Mark as processing
              </Button>
            ) : null}
            {vo.status === 'SHIPPED' ? (
              <Button variant="secondary" block onClick={() => update.mutate({ status: 'DELIVERED' })} disabled={update.isPending}>
                Mark as delivered
              </Button>
            ) : null}
            <Button variant="secondary" block onClick={() => window.print()}>
              <Printer className="size-4" aria-hidden="true" /> Print packing slip
            </Button>
            {canShip ? (
              <Button variant="danger-ghost" block onClick={() => setCancelOpen(true)}>
                Cancel package
              </Button>
            ) : null}
          </div>
        </Card>
        <Card>
          <CardHeader title="Ship to" />
          <AddressBlock address={vo.order?.shippingAddress ?? vo.shippingAddress} />
        </Card>
      </div>
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={`Cancel package for order #${number}?`}
        description="The customer will be refunded for your items and notified. This can't be undone."
        cancelLabel="Keep package"
        confirmLabel="Cancel package"
        loading={update.isPending}
        onConfirm={() => update.mutate({ status: 'CANCELLED' })}
      />
    </div>
  );
}
