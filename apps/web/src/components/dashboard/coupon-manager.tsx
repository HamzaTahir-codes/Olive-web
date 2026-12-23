'use client';

import * as DM from '@radix-ui/react-dropdown-menu';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, MoreHorizontal, Plus, Ticket } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RadioCard, Switch } from '@/components/ui/checkbox';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/field';
import { ConfirmDialog } from '@/components/ui/modal';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Table, TableEmpty, Td, Th, THead, Tr } from '@/components/ui/table';
import { errorMessage, isApiError } from '@/lib/api/client';
import type { Coupon, CouponInput, CouponType } from '@/lib/api/types';
import { centsToDollarsInput, dollarsToCents, formatDate, formatPrice } from '@/lib/format';
import { toast } from '@/lib/toast';
import { PageHeader } from './shell';

export interface CouponApi {
  list: () => Promise<Coupon[]>;
  create: (b: CouponInput) => Promise<Coupon>;
  update: (id: string, b: Partial<CouponInput>) => Promise<Coupon>;
  remove?: (id: string) => Promise<void>;
}

export function couponState(c: Coupon, now = new Date()): { label: string; variant: BadgeProps['variant'] } {
  if (!c.isActive) return { label: 'Disabled', variant: 'neutral' };
  if (c.endsAt && new Date(c.endsAt) < now) return { label: 'Expired', variant: 'neutral' };
  if (c.maxUses && c.usedCount >= c.maxUses) return { label: 'Used up', variant: 'neutral' };
  if (c.startsAt && new Date(c.startsAt) > now) return { label: 'Scheduled', variant: 'info' };
  return { label: 'Active', variant: 'success' };
}

export const couponValueLabel = (c: Pick<Coupon, 'type' | 'value'>) => (c.type === 'PERCENT' ? `${c.value}%` : `${formatPrice(c.value)} off`);

const toDateInput = (iso?: string | null) => (iso ? iso.slice(0, 10) : '');

interface FormState {
  code: string;
  type: CouponType;
  value: string;
  minSubtotal: string;
  maxUses: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

function CouponDrawer({ open, onOpenChange, coupon, api, scopeLabel }: { open: boolean; onOpenChange: (o: boolean) => void; coupon: Coupon | null; api: CouponApi; scopeLabel: string }) {
  const qc = useQueryClient();
  const [f, setF] = useState<FormState>(() =>
    coupon
      ? {
          code: coupon.code,
          type: coupon.type,
          value: coupon.type === 'PERCENT' ? String(coupon.value) : centsToDollarsInput(coupon.value),
          minSubtotal: coupon.minSubtotalCents ? centsToDollarsInput(coupon.minSubtotalCents) : '',
          maxUses: coupon.maxUses ? String(coupon.maxUses) : '',
          startsAt: toDateInput(coupon.startsAt),
          endsAt: toDateInput(coupon.endsAt),
          isActive: coupon.isActive,
        }
      : { code: '', type: 'PERCENT', value: '', minSubtotal: '', maxUses: '', startsAt: '', endsAt: '', isActive: true },
  );
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const set = (p: Partial<FormState>) => setF((x) => ({ ...x, ...p }));
  const valueNum = f.type === 'PERCENT' ? parseInt(f.value, 10) : dollarsToCents(f.value);
  const minCents = f.minSubtotal ? dollarsToCents(f.minSubtotal) : 0;

  const m = useMutation({
    mutationFn: () => {
      const body: CouponInput = {
        code: f.code.trim().toUpperCase(),
        type: f.type,
        value: valueNum ?? 0,
        minSubtotalCents: minCents ?? 0,
        maxUses: f.maxUses ? parseInt(f.maxUses, 10) : null,
        startsAt: f.startsAt ? new Date(`${f.startsAt}T00:00:00`).toISOString() : null,
        endsAt: f.endsAt ? new Date(`${f.endsAt}T23:59:59`).toISOString() : null,
        isActive: f.isActive,
      };
      if (coupon) {
        const { code: _c, type: _t, ...patch } = body;
        return api.update(coupon.id, patch);
      }
      return api.create(body);
    },
    onSuccess: (c) => {
      toast.success(coupon ? `Coupon ${c.code} saved.` : `Coupon ${c.code} created.`);
      void qc.invalidateQueries({ queryKey: ['coupons', scopeLabel] });
      onOpenChange(false);
    },
    onError: (e) => {
      if (isApiError(e) && e.status === 409) setErrors({ code: 'That code is already in use. Try another.' });
      else {
        const fe = isApiError(e) ? e.fieldErrors() : {};
        if (Object.keys(fe).length) setErrors(fe as typeof errors);
        toast.error("Couldn't save coupon", { body: errorMessage(e) });
      }
    },
  });

  const submit = () => {
    const e: typeof errors = {};
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(f.code.trim())) e.code = 'Use 3–40 letters, numbers, - or _.';
    if (!valueNum || valueNum < 1) e.value = f.type === 'PERCENT' ? 'Enter a percentage from 1 to 100.' : 'Enter an amount greater than $0.';
    if (f.type === 'PERCENT' && valueNum && valueNum > 100) e.value = 'Enter a percentage from 1 to 100.';
    if (f.minSubtotal && minCents === null) e.minSubtotal = 'Enter a valid amount.';
    if (f.maxUses && !/^\d+$/.test(f.maxUses)) e.maxUses = 'Enter a whole number.';
    if (f.startsAt && f.endsAt && f.endsAt < f.startsAt) e.endsAt = 'End date must be after the start date.';
    setErrors(e);
    if (!Object.keys(e).length) m.mutate();
  };

  const preview =
    valueNum && valueNum > 0
      ? `Customers save ${f.type === 'PERCENT' ? `${valueNum}%` : formatPrice(valueNum)}${minCents ? ` on orders over ${formatPrice(minCents)}` : ''} ${scopeLabel === 'platform' ? 'across the marketplace' : 'from your store'}.`
      : 'Set a discount to see a preview.';

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={coupon ? `Edit ${coupon.code}` : 'Create coupon'}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} loading={m.isPending}>
            {coupon ? 'Save coupon' : 'Create coupon'}
          </Button>
        </div>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="space-y-4"
      >
        <div className="flex items-end gap-2">
          <Input
            label="Code"
            containerClassName="flex-1"
            value={f.code}
            onChange={(e) => set({ code: e.target.value.toUpperCase() })}
            error={errors.code}
            disabled={!!coupon}
            className="font-mono uppercase"
          />
          {!coupon ? (
            <Button variant="secondary" onClick={() => set({ code: `OLIVE${Math.random().toString(36).slice(2, 7).toUpperCase()}` })}>
              Generate
            </Button>
          ) : null}
        </div>
        <fieldset disabled={!!coupon}>
          <legend className="mb-2 text-sm font-medium">Discount type</legend>
          <div className="grid grid-cols-2 gap-3">
            <RadioCard name="ctype" label="Percent" description="e.g. 15% off" checked={f.type === 'PERCENT'} onChange={() => set({ type: 'PERCENT' })} />
            <RadioCard name="ctype" label="Fixed amount" description="e.g. $5 off" checked={f.type === 'FIXED'} onChange={() => set({ type: 'FIXED' })} />
          </div>
        </fieldset>
        <Input
          label={f.type === 'PERCENT' ? 'Percent off' : 'Amount off'}
          prefixText={f.type === 'FIXED' ? '$' : undefined}
          inputMode="decimal"
          value={f.value}
          onChange={(e) => set({ value: e.target.value })}
          error={errors.value}
          className="text-right tabular-nums"
        />
        <Input label="Minimum subtotal (optional)" prefixText="$" inputMode="decimal" value={f.minSubtotal} onChange={(e) => set({ minSubtotal: e.target.value })} error={errors.minSubtotal} className="text-right tabular-nums" />
        <Input label="Max uses (optional)" inputMode="numeric" value={f.maxUses} onChange={(e) => set({ maxUses: e.target.value })} error={errors.maxUses} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Starts" type="date" value={f.startsAt} onChange={(e) => set({ startsAt: e.target.value })} />
          <Input label="Ends" type="date" value={f.endsAt} onChange={(e) => set({ endsAt: e.target.value })} error={errors.endsAt} />
        </div>
        <Switch label="Active" checked={f.isActive} onCheckedChange={(isActive) => set({ isActive })} />
        <p className="rounded-md bg-surface-sunken p-3 text-sm text-fg-muted">{preview}</p>
      </form>
    </Drawer>
  );
}

export function CouponManager({ api, scope }: { api: CouponApi; scope: 'vendor' | 'platform' }) {
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['coupons', scope], queryFn: api.list });
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<Coupon | null>(null);
  const toggle = useMutation({
    mutationFn: (c: Coupon) => api.update(c.id, { isActive: !c.isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['coupons', scope] }),
    onError: (e) => toast.error("Couldn't save changes", { body: errorMessage(e) }),
  });
  const del = useMutation({
    mutationFn: (c: Coupon) => api.remove!(c.id),
    onSuccess: () => {
      setDeleting(null);
      toast.info('Coupon deleted.');
      void qc.invalidateQueries({ queryKey: ['coupons', scope] });
    },
    onError: (e) => toast.error("Couldn't delete coupon", { body: errorMessage(e) }),
  });
  const openNew = () => {
    setEditing(null);
    setOpen(true);
  };
  const rows = data ?? [];
  return (
    <>
      <PageHeader
        title={scope === 'platform' ? 'Platform coupons' : 'Coupons'}
        description={scope === 'platform' ? 'Discount codes valid across every store.' : 'Discount codes for your store.'}
        actions={
          <Button onClick={openNew}>
            <Plus className="size-4" aria-hidden="true" /> Create coupon
          </Button>
        }
      />
      {isLoading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : isError ? (
        <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
          Couldn&apos;t load coupons.
        </Alert>
      ) : (
        <Table caption="Coupons">
          <THead>
            <tr>
              <Th>Code</Th>
              <Th>Discount</Th>
              <Th numeric>Min subtotal</Th>
              <Th>Usage</Th>
              <Th>Active window</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </THead>
          <tbody>
            {rows.length === 0 ? (
              <TableEmpty colSpan={7}>
                <EmptyState icon={Ticket} title="No coupons yet" description="Create a discount code to reward loyal customers." action={<Button onClick={openNew}>Create coupon</Button>} />
              </TableEmpty>
            ) : (
              rows.map((c) => {
                const st = couponState(c);
                const pct = c.maxUses ? Math.min(100, (c.usedCount / c.maxUses) * 100) : 0;
                return (
                  <Tr key={c.id}>
                    <Td>
                      <span className="flex items-center gap-1">
                        <span className="font-mono font-medium">{c.code}</span>
                        {scope === 'platform' ? <Badge variant="accent">Platform-wide</Badge> : null}
                        <button
                          type="button"
                          className="inline-flex size-9 items-center justify-center rounded-md text-fg-muted hover:bg-fg/5"
                          aria-label={`Copy ${c.code}`}
                          onClick={() => {
                            void navigator.clipboard?.writeText(c.code);
                            toast.success('Copied to clipboard.');
                          }}
                        >
                          <Copy className="size-4" aria-hidden="true" />
                        </button>
                      </span>
                    </Td>
                    <Td>{couponValueLabel(c)}</Td>
                    <Td numeric>{c.minSubtotalCents ? formatPrice(c.minSubtotalCents) : '—'}</Td>
                    <Td>
                      <span className="tabular-nums">
                        {c.usedCount}
                        {c.maxUses ? ` / ${c.maxUses}` : ''}
                      </span>
                      {c.maxUses ? (
                        <span className="mt-1 block h-1 w-20 overflow-hidden rounded-pill bg-surface-sunken" aria-hidden="true">
                          <span className="block h-full bg-primary" style={{ width: `${pct}%` }} />
                        </span>
                      ) : null}
                    </Td>
                    <Td className="whitespace-nowrap text-fg-muted">
                      {c.startsAt || c.endsAt ? `${c.startsAt ? formatDate(c.startsAt) : 'Now'} – ${c.endsAt ? formatDate(c.endsAt) : 'No end'}` : 'Always'}
                    </Td>
                    <Td>
                      <Badge variant={st.variant}>{st.label}</Badge>
                    </Td>
                    <Td>
                      <DM.Root modal={false}>
                        <DM.Trigger className="inline-flex size-10 items-center justify-center rounded-md hover:bg-fg/5" aria-label={`Actions for ${c.code}`}>
                          <MoreHorizontal className="size-5" aria-hidden="true" />
                        </DM.Trigger>
                        <DM.Portal>
                          <DM.Content align="end" className="z-dropdown w-44 rounded-lg border border-line bg-surface-raised p-1 shadow-md">
                            <DM.Item
                              className="flex h-10 cursor-pointer items-center rounded-md px-3 text-sm outline-none data-[highlighted]:bg-primary-subtle"
                              onSelect={() => {
                                setEditing(c);
                                setOpen(true);
                              }}
                            >
                              Edit
                            </DM.Item>
                            <DM.Item className="flex h-10 cursor-pointer items-center rounded-md px-3 text-sm outline-none data-[highlighted]:bg-primary-subtle" onSelect={() => toggle.mutate(c)}>
                              {c.isActive ? 'Disable' : 'Enable'}
                            </DM.Item>
                            {api.remove ? (
                              <DM.Item className="flex h-10 cursor-pointer items-center rounded-md px-3 text-sm text-danger-text outline-none data-[highlighted]:bg-danger-subtle" onSelect={() => setDeleting(c)}>
                                Delete
                              </DM.Item>
                            ) : null}
                          </DM.Content>
                        </DM.Portal>
                      </DM.Root>
                    </Td>
                  </Tr>
                );
              })
            )}
          </tbody>
        </Table>
      )}
      {open ? <CouponDrawer key={editing?.id ?? 'new'} open={open} onOpenChange={setOpen} coupon={editing} api={api} scopeLabel={scope} /> : null}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.code}?`}
        description="Customers will no longer be able to use this code."
        confirmLabel="Delete coupon"
        loading={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </>
  );
}
