'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/field';
import { ConfirmDialog, Modal } from '@/components/ui/modal';
import { adminApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import type { AdminVendor, VendorStatus } from '@/lib/api/types';
import { toast } from '@/lib/toast';

/** Approve / Reject (reason ≥ 20 chars) / Suspend (confirm) / Reinstate — never optimistic. */
export function VendorActions({ vendor, size = 'sm' }: { vendor: AdminVendor; size?: 'sm' | 'md' }) {
  const qc = useQueryClient();
  const [reject, setReject] = useState(false);
  const [suspend, setSuspend] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: (v: { status: VendorStatus; reason?: string }) => adminApi.updateVendor(vendor.id, v),
    onSuccess: (_r, v) => {
      setReject(false);
      setSuspend(false);
      setReason('');
      if (v.status === 'APPROVED') toast.success(`${vendor.name} approved. They've been notified.`);
      else if (v.status === 'REJECTED') toast.info(`${vendor.name} rejected. They've been notified.`);
      else if (v.status === 'SUSPENDED')
        toast.warning(`${vendor.name} suspended. Their products are hidden.`, {
          action: { label: 'Undo', onClick: () => m.mutate({ status: 'APPROVED' }) },
        });
      void qc.invalidateQueries({ queryKey: ['admin', 'vendors'] });
    },
    onError: (e) => toast.error("Couldn't update vendor", { body: errorMessage(e) }),
  });
  const products = vendor.productCount ?? vendor._count?.products ?? 0;
  return (
    <div className="flex flex-wrap gap-2">
      {vendor.status === 'PENDING' || vendor.status === 'REJECTED' ? (
        <Button size={size} onClick={() => m.mutate({ status: 'APPROVED' })} loading={m.isPending && m.variables?.status === 'APPROVED'}>
          Approve
        </Button>
      ) : null}
      {vendor.status === 'PENDING' ? (
        <Button size={size} variant="danger-ghost" onClick={() => setReject(true)}>
          Reject
        </Button>
      ) : null}
      {vendor.status === 'APPROVED' ? (
        <Button size={size} variant="danger-ghost" onClick={() => setSuspend(true)}>
          Suspend
        </Button>
      ) : null}
      {vendor.status === 'SUSPENDED' ? (
        <Button size={size} variant="secondary" onClick={() => m.mutate({ status: 'APPROVED' })} loading={m.isPending}>
          Reinstate
        </Button>
      ) : null}
      <Modal
        open={reject}
        onOpenChange={setReject}
        title={`Reject ${vendor.name}?`}
        description="The grower will see your message."
        dismissible={!m.isPending}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReject(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={m.isPending}
              onClick={() => {
                if (reason.trim().length < 20) {
                  setReasonError('Tell the grower why (at least 20 characters). They’ll see this message.');
                  return;
                }
                m.mutate({ status: 'REJECTED', reason: reason.trim() });
              }}
            >
              Reject application
            </Button>
          </>
        }
      >
        <Textarea label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={reasonError ?? undefined} maxLength={500} showCount />
      </Modal>
      <ConfirmDialog
        open={suspend}
        onOpenChange={setSuspend}
        title={`Suspend ${vendor.name}?`}
        description={`${products} products will be hidden and new orders paused. The vendor will be notified.`}
        confirmLabel="Suspend store"
        loading={m.isPending}
        onConfirm={() => m.mutate({ status: 'SUSPENDED' })}
      />
    </div>
  );
}
