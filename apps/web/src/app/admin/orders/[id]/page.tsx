'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Copy } from 'lucide-react';
import Link from 'next/link';
import { use, useState } from 'react';
import { AddressBlock, PackageCard, Totals, packagesOf } from '@/components/orders/order-parts';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Input, Select, Textarea } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { PDPSkeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import { formatDateTime, formatPrice } from '@/lib/format';
import { orderStatus } from '@/lib/status';
import { toast } from '@/lib/toast';

const REASONS = ['Damaged in transit', 'Not as described', 'Never arrived', 'Customer request', 'Other'];

export default function AdminOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const { data: o, isLoading, isError, refetch } = useQuery({ queryKey: ['admin', 'order', id], queryFn: () => adminApi.order(id) });
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [confirmNo, setConfirmNo] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const refund = useMutation({
    mutationFn: () => adminApi.refund(id, { reason, note: note || undefined }),
    onSuccess: () => {
      setOpen(false);
      toast.success(`Refund of ${formatPrice(o?.totalCents)} issued.`, {
        body: "It can take 5–10 days to appear on the customer's statement.",
      });
      void qc.invalidateQueries({ queryKey: ['admin', 'order', id] });
      void qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
    },
    onError: (e) => setFormError(errorMessage(e)),
  });

  if (isLoading) return <PDPSkeleton />;
  if (isError || !o)
    return (
      <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
        Couldn&apos;t load this order.
      </Alert>
    );
  const big = o.totalCents > 50_000;
  const canRefund = ['PAID', 'PARTIALLY_SHIPPED', 'SHIPPED', 'DELIVERED'].includes(o.status);
  const pkgs = packagesOf(o);

  const submit = () => {
    setFormError(null);
    if (!reason) return setFormError('Choose a reason for the refund.');
    if (big && confirmNo.trim() !== o.number) return setFormError('Type the order number to confirm.');
    refund.mutate();
  };

  return (
    <div className="space-y-6">
      <Link href="/admin/orders" className="inline-flex min-h-touch items-center gap-1 text-sm text-fg-muted hover:text-fg">
        <ChevronLeft className="size-4" aria-hidden="true" /> Orders
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="font-display text-3xl font-medium">Order #{o.number}</h1>
          <StatusBadge entry={orderStatus[o.status]} />
        </div>
        {canRefund ? (
          <Button variant="danger" onClick={() => setOpen(true)}>
            Refund order
          </Button>
        ) : null}
      </div>
      <p className="text-sm text-fg-muted">
        Placed {formatDateTime(o.createdAt)} by {o.user?.name} ({o.user?.email})
      </p>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {pkgs.map((vo, i) => (
            <div key={vo.id} className="space-y-2">
              <PackageCard vo={vo} index={i} count={pkgs.length} />
              {vo.commissionCents !== undefined ? (
                <p className="px-1 text-xs text-fg-muted">
                  Commission {formatPrice(vo.commissionCents)} · Vendor payout {formatPrice(vo.payoutCents)}
                </p>
              ) : null}
            </div>
          ))}
        </div>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Summary" />
            <Totals o={o} />
          </Card>
          <Card>
            <CardHeader title="Shipping address" />
            <AddressBlock address={o.shippingAddress} />
          </Card>
          {o.paymentIntentId ? (
            <Card>
              <CardHeader title="Payment" />
              <p className="flex items-center gap-2 font-mono text-xs">
                <span className="truncate">{o.paymentIntentId}</span>
                <button
                  type="button"
                  aria-label="Copy PaymentIntent ID"
                  className="inline-flex size-9 items-center justify-center rounded-md hover:bg-fg/5"
                  onClick={() => {
                    void navigator.clipboard?.writeText(o.paymentIntentId!);
                    toast.success('Copied to clipboard.');
                  }}
                >
                  <Copy className="size-4" aria-hidden="true" />
                </button>
              </p>
            </Card>
          ) : null}
        </div>
      </div>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={`Refund ${formatPrice(o.totalCents)} to ${o.user?.name ?? 'customer'}?`}
        description="The payment will be returned to the original card. Vendor payouts are adjusted."
        dismissible={!refund.isPending}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={refund.isPending}>
              Cancel
            </Button>
            <Button variant="danger" loading={refund.isPending} onClick={submit}>
              {refund.isPending ? 'Refunding…' : `Refund ${formatPrice(o.totalCents)}`}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError ? (
            <Alert variant="danger" live>
              {formError}
            </Alert>
          ) : null}
          <p className="text-sm">
            Amount: <strong className="tabular-nums">{formatPrice(o.totalCents)}</strong> (full refund)
          </p>
          <Select
            label="Reason"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Choose a reason"
            options={REASONS.map((r) => ({ value: r, label: r }))}
          />
          <Textarea label="Note (internal, optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          {big ? <Input label={`Type ${o.number} to confirm`} value={confirmNo} onChange={(e) => setConfirmNo(e.target.value)} /> : null}
        </div>
      </Modal>
    </div>
  );
}
