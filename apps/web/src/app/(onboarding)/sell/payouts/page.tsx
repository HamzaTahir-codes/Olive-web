'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Landmark } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import { StripeConnectCard, useStripeStatus } from '@/components/dashboard/stripe-connect';
import { Button } from '@/components/ui/button';
import { toast } from '@/lib/toast';

export default function OnboardingPayoutsPage() {
  const qc = useQueryClient();
  const { data } = useStripeStatus();
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('return') === '1') void qc.invalidateQueries({ queryKey: ['vendor', 'stripe'] });
  }, [qc]);
  useEffect(() => {
    if (data?.payoutsEnabled && new URLSearchParams(window.location.search).get('return') === '1') toast.success("Payouts connected. You're ready to get paid.");
  }, [data?.payoutsEnabled]);
  return (
    <div className="space-y-6">
      <div className="text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-pill bg-primary-subtle text-primary-subtle-fg">
          <Landmark className="size-8" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-display-sm font-medium">Get paid with Stripe</h1>
      </div>
      <ul className="mx-auto max-w-sm list-inside list-disc space-y-1 text-sm text-fg-muted">
        <li>Secure, bank-grade payments</li>
        <li>Payouts every 7 days</li>
        <li>Paid to a bank account in your country</li>
      </ul>
      <div className="flex justify-center">
        <StripeConnectCard compact />
      </div>
      <div className="flex items-center justify-between border-t border-line pt-6">
        <Button asChild variant="secondary">
          <Link href="/sell/profile">Back</Link>
        </Button>
        {data?.payoutsEnabled ? (
          <Button asChild>
            <Link href="/sell/status">Continue</Link>
          </Button>
        ) : (
          <Link href="/sell/status" className="text-sm text-link underline underline-offset-4">
            I&apos;ll do this later
          </Link>
        )}
      </div>
    </div>
  );
}
