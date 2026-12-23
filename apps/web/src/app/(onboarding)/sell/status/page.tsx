'use client';

import { CheckCircle2, Circle, Clock, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useStripeStatus } from '@/components/dashboard/stripe-connect';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useVendorMe } from '@/lib/vendor';

export default function OnboardingStatusPage() {
  const { data: v, isLoading } = useVendorMe();
  const { data: stripe } = useStripeStatus();
  if (isLoading) return <Spinner className="mx-auto size-6" label="Loading…" />;
  if (!v)
    return (
      <div className="text-center">
        <Button asChild>
          <Link href="/sell/apply">Apply to sell</Link>
        </Button>
      </div>
    );
  if (v.status === 'APPROVED')
    return (
      <div className="text-center">
        <CheckCircle2 className="mx-auto size-16 text-success-text" aria-hidden="true" />
        <h1 className="mt-4 text-display-sm font-medium">You&apos;re approved!</h1>
        <p className="mt-2 text-fg-muted">Publish your products to start selling.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button asChild>
            <Link href="/vendor">Go to dashboard</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/vendor/products">Publish products</Link>
          </Button>
        </div>
      </div>
    );
  if (v.status === 'REJECTED' || v.status === 'SUSPENDED')
    return (
      <div className="space-y-4 text-center">
        <XCircle className="mx-auto size-16 text-danger-text" aria-hidden="true" />
        <Alert variant="danger" title={v.status === 'REJECTED' ? "Your application wasn't approved." : 'Your store is suspended.'}>
          We&apos;ve emailed you the reason. Questions? Contact support and we&apos;ll help.
        </Alert>
        <Button asChild variant="secondary">
          <a href="mailto:support@olivia.market">Contact support</a>
        </Button>
      </div>
    );
  const items = [
    { ok: true, label: 'Application' },
    { ok: !!(v.logoUrl || v.bannerUrl || v.description), label: 'Store profile' },
    { ok: !!stripe?.payoutsEnabled, label: 'Payouts' },
  ];
  return (
    <div className="space-y-6 text-center">
      <span className="mx-auto flex size-16 items-center justify-center rounded-pill bg-warning-subtle text-warning-text">
        <Clock className="size-8" aria-hidden="true" />
      </span>
      <div>
        <h1 className="text-display-sm font-medium">Your application is under review</h1>
        <p className="mt-2 text-fg-muted">This usually takes 1–2 business days. We&apos;ll email you when there&apos;s a decision.</p>
      </div>
      <ul className="mx-auto w-fit space-y-2 text-left text-sm">
        {items.map((i) => (
          <li key={i.label} className="flex items-center gap-2">
            {i.ok ? <CheckCircle2 className="size-5 text-success-text" aria-hidden="true" /> : <Circle className="size-5 text-fg-subtle" aria-hidden="true" />}
            {i.label}
            <span className="sr-only">{i.ok ? ' (done)' : ' (to do)'}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-fg-muted">Meanwhile, you can prepare products — they&apos;ll be saved as drafts.</p>
      <Button asChild>
        <Link href="/vendor/products/new">Add your first products</Link>
      </Button>
    </div>
  );
}
