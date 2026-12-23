'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { Logo } from '@/components/layout/logo';
import { type StepState, Stepper } from '@/components/ui/stepper';
import { useStripeStatus } from '@/components/dashboard/stripe-connect';
import { useAuth } from '@/lib/auth/hooks';
import { useVendorMe } from '@/lib/vendor';

const STEPS = [
  { label: 'Apply', href: '/sell/apply' },
  { label: 'Store profile', href: '/sell/profile' },
  { label: 'Payouts', href: '/sell/payouts' },
  { label: 'Approval', href: '/sell/status' },
];

function OnboardingStepper() {
  const pathname = usePathname();
  const { user } = useAuth();
  const hasVendor = !!user?.vendor || user?.role === 'VENDOR';
  const { data: vendor } = useVendorMe(hasVendor);
  const { data: stripe } = useStripeStatus(hasVendor);
  const current = Math.max(0, STEPS.findIndex((s) => pathname.startsWith(s.href)));
  const done = [hasVendor, !!(vendor?.logoUrl || vendor?.bannerUrl || vendor?.description), !!stripe?.payoutsEnabled, vendor?.status === 'APPROVED'];
  const steps = STEPS.map((s, i): { label: string; href?: string; state: StepState } => {
    if (i === current) {
      if (i === 3 && vendor?.status === 'PENDING') return { ...s, state: 'waiting' };
      if (i === 3 && (vendor?.status === 'REJECTED' || vendor?.status === 'SUSPENDED')) return { ...s, state: 'error' };
      return { ...s, state: 'current' };
    }
    return { ...s, state: done[i] || i < current ? 'complete' : 'upcoming', href: hasVendor && i > 0 ? s.href : undefined };
  });
  return <Stepper steps={steps} label="Store setup progress" />;
}

export function OnboardingFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line">
        <div className="mx-auto flex h-header max-w-content items-center justify-between px-4 md:px-6 lg:px-8">
          <Logo />
          <Link href="/" className="text-sm font-medium text-link underline-offset-4 hover:underline">
            Save &amp; exit
          </Link>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-narrow px-4 py-8 md:px-6">
        <RequireAuth>
          <OnboardingStepper />
          <div className="mt-8 rounded-xl border border-line bg-surface p-6 shadow-sm md:p-8">{children}</div>
        </RequireAuth>
      </main>
    </div>
  );
}
