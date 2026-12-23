'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { vendorApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import { qk } from '@/lib/query-client';
import { toast } from '@/lib/toast';

export function useStripeStatus(enabled = true) {
  return useQuery({ queryKey: ['vendor', 'stripe'], queryFn: vendorApi.stripeStatus, staleTime: 30_000, enabled, retry: false });
}

/** Connect / continue Stripe Express onboarding (redirects to Stripe; mock mode returns a local URL). */
export function StripeConnectCard({ compact = false }: { compact?: boolean }) {
  const qc = useQueryClient();
  const { data: s, isLoading } = useStripeStatus();
  const onboard = useMutation({
    mutationFn: vendorApi.stripeOnboard,
    onSuccess: ({ url }) => {
      void qc.invalidateQueries({ queryKey: qk.vendorMe });
      window.location.assign(url);
    },
    onError: (e) => toast.error("Couldn't start Stripe setup", { body: errorMessage(e) }),
  });
  if (isLoading) return <p className="text-sm text-fg-muted">Checking Stripe status…</p>;
  const connected = !!s?.payoutsEnabled;
  const started = !!s?.connected || !!s?.detailsSubmitted;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {connected ? (
          <Badge variant="success">
            <CheckCircle2 className="size-3.5" aria-hidden="true" /> Connected
          </Badge>
        ) : started ? (
          <Badge variant="warning">Action required</Badge>
        ) : (
          <Badge variant="neutral">Not connected</Badge>
        )}
        {s?.mock ? <Badge variant="info">Test mode</Badge> : null}
      </div>
      {!compact ? (
        <p className="text-sm text-fg-muted">
          {connected
            ? "Payouts connected. You're ready to get paid."
            : started
              ? 'Stripe needs a few more details before you can receive payouts.'
              : 'Get paid with Stripe: secure transfers to your bank every 7 days.'}
        </p>
      ) : null}
      {!connected ? (
        <Button onClick={() => onboard.mutate()} loading={onboard.isPending}>
          {started ? 'Continue on Stripe' : 'Connect with Stripe'} <ExternalLink className="size-4" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}
