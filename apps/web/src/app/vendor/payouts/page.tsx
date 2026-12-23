'use client';

import { useQuery } from '@tanstack/react-query';
import { Wallet } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/shell';
import { StripeConnectCard } from '@/components/dashboard/stripe-connect';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Table, TableEmpty, Td, Th, THead, Tr } from '@/components/ui/table';
import { vendorApi } from '@/lib/api/endpoints';
import { formatDate, formatPrice } from '@/lib/format';
import { payoutStatus } from '@/lib/status';

export default function PayoutsPage() {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['vendor', 'payouts'], queryFn: vendorApi.payouts });
  const rows = data?.data ?? [];
  return (
    <>
      <PageHeader title="Payouts" />
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader title="Stripe payouts" />
          <StripeConnectCard />
        </Card>
        <Card>
          <CardHeader title="Next payout (est.)" />
          <p className="text-3xl font-semibold tabular-nums">{formatPrice(data?.pendingBalanceCents ?? 0)}</p>
          <p className="mt-1 text-sm text-fg-muted">From shipped and delivered orders not yet paid out. Payouts run every 7 days.</p>
        </Card>
      </div>
      {isLoading ? (
        <TableSkeleton rows={5} cols={5} />
      ) : isError ? (
        <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
          Couldn&apos;t load payouts.
        </Alert>
      ) : (
        <Table caption="Payout history">
          <THead>
            <tr>
              <Th>Period</Th>
              <Th numeric>Amount</Th>
              <Th>Status</Th>
              <Th>Stripe transfer</Th>
              <Th>Date</Th>
            </tr>
          </THead>
          <tbody>
            {rows.length === 0 ? (
              <TableEmpty colSpan={5}>
                <EmptyState icon={Wallet} title="No payouts yet" description="Payouts appear here after your first delivered order." />
              </TableEmpty>
            ) : (
              rows.map((p) => (
                <Tr key={p.id}>
                  <Td className="whitespace-nowrap">
                    {formatDate(p.periodStart)} – {formatDate(p.periodEnd)}
                  </Td>
                  <Td numeric>{formatPrice(p.amountCents)}</Td>
                  <Td>
                    <StatusBadge entry={payoutStatus[p.status]} />
                    {p.status === 'FAILED' ? <span className="mt-1 block text-xs text-danger-text">Update your bank details in Stripe.</span> : null}
                  </Td>
                  <Td className="max-w-[12ch] truncate font-mono text-xs" title={p.stripeTransferId ?? undefined}>
                    {p.stripeTransferId ?? '—'}
                  </Td>
                  <Td className="whitespace-nowrap">{formatDate(p.createdAt)}</Td>
                </Tr>
              ))
            )}
          </tbody>
        </Table>
      )}
    </>
  );
}
