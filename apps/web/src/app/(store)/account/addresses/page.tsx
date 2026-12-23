'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { AddressFields, cleanAddress, emptyAddress } from '@/components/forms/address-fields';
import { AddressBlock } from '@/components/orders/order-parts';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog, Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { addressApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import type { Address } from '@/lib/api/types';
import { qk } from '@/lib/query-client';
import { toast } from '@/lib/toast';
import { type AddressFormValues, addressSchema } from '@/lib/validation';

function AddressModal({ open, onOpenChange, address }: { open: boolean; onOpenChange: (o: boolean) => void; address: Address | null }) {
  const qc = useQueryClient();
  const [isDefault, setIsDefault] = useState(address?.isDefault ?? false);
  const form = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    values: address
      ? {
          name: address.name ?? '',
          phone: address.phone ?? '',
          country: address.country,
          line1: address.line1,
          line2: address.line2 ?? '',
          city: address.city,
          state: address.state ?? '',
          postalCode: address.postalCode,
          label: address.label ?? '',
        }
      : emptyAddress,
  });
  const m = useMutation({
    mutationFn: (v: AddressFormValues) => {
      const body = { ...cleanAddress(v), isDefault };
      return address ? addressApi.update(address.id, body) : addressApi.create(body);
    },
    onSuccess: () => {
      toast.success('Address saved.');
      void qc.invalidateQueries({ queryKey: qk.addresses });
      onOpenChange(false);
    },
  });
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={address ? 'Edit address' : 'Add address'}>
      <form noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-4">
        {m.isError ? (
          <Alert variant="danger" live>
            {errorMessage(m.error)}
          </Alert>
        ) : null}
        <AddressFields register={form.register} errors={form.formState.errors} showLabel idPrefix="acct" />
        <Checkbox label="Use as my default address" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={m.isPending}>
            Save address
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function AddressesPage() {
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.addresses, queryFn: addressApi.list });
  const [editing, setEditing] = useState<Address | null>(null);
  const [modal, setModal] = useState(false);
  const [deleting, setDeleting] = useState<Address | null>(null);
  const del = useMutation({
    mutationFn: (a: Address) => addressApi.remove(a.id),
    onSuccess: (_r, a) => {
      setDeleting(null);
      void qc.invalidateQueries({ queryKey: qk.addresses });
      toast.info('Address deleted.', {
        action: {
          label: 'Undo',
          onClick: () => {
            const { id: _id, ...rest } = a;
            void addressApi.create(rest).then(() => qc.invalidateQueries({ queryKey: qk.addresses }));
          },
        },
      });
    },
    onError: (e) => toast.error("Couldn't delete address", { body: errorMessage(e) }),
  });
  const setDefault = useMutation({
    mutationFn: (a: Address) => addressApi.update(a.id, { isDefault: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.addresses }),
    onError: (e) => toast.error("Couldn't update address", { body: errorMessage(e) }),
  });
  const openNew = () => {
    setEditing(null);
    setModal(true);
  };

  return (
    <div>
      <h1 className="text-display-sm font-medium">Addresses</h1>
      <div className="mt-6">
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-44 rounded-lg" />
            ))}
          </div>
        ) : isError ? (
          <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
            Couldn&apos;t load addresses.
          </Alert>
        ) : !data?.length ? (
          <EmptyState icon={MapPin} title="No saved addresses" description="Add an address to check out faster." action={<Button onClick={openNew}>Add address</Button>} />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <li>
              <button
                type="button"
                onClick={openNew}
                className="flex h-full min-h-44 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line-strong text-sm font-medium text-fg-muted hover:border-primary hover:text-fg"
              >
                <Plus className="size-6" aria-hidden="true" /> Add address
              </button>
            </li>
            {data.map((a) => (
              <li key={a.id} className="flex flex-col rounded-lg border border-line bg-surface p-4">
                <div className="mb-2 flex items-center gap-2">
                  <p className="font-semibold">{a.label || 'Address'}</p>
                  {a.isDefault ? <Badge variant="primary">Default</Badge> : null}
                </div>
                <AddressBlock address={a} />
                <div className="mt-auto flex flex-wrap gap-1 pt-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditing(a);
                      setModal(true);
                    }}
                  >
                    Edit<span className="sr-only"> {a.label}</span>
                  </Button>
                  <Button variant="danger-ghost" size="sm" onClick={() => setDeleting(a)}>
                    Delete<span className="sr-only"> {a.label}</span>
                  </Button>
                  {!a.isDefault ? (
                    <Button variant="ghost" size="sm" onClick={() => setDefault.mutate(a)}>
                      Set as default
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {modal ? <AddressModal open={modal} onOpenChange={setModal} address={editing} /> : null}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this address?"
        description={`${deleting?.label || 'This address'} will be removed from your saved addresses.`}
        confirmLabel="Delete address"
        loading={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </div>
  );
}
