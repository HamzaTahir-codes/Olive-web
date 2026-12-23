import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AccountNav } from '@/components/account/account-nav';
import { VerifyBanner } from '@/components/account/verify-banner';
import { RequireAuth } from '@/components/auth/require-auth';

export const metadata: Metadata = { title: 'My account', robots: { index: false } };

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-content px-4 py-6 md:px-6 lg:px-8 lg:py-10">
      <RequireAuth>
        <p className="font-display text-display-sm font-medium lg:hidden" aria-hidden="true">
          My account
        </p>
        <div className="mt-4 grid gap-8 lg:mt-0 lg:grid-cols-[14rem_1fr]">
          <aside>
            <AccountNav />
          </aside>
          <div className="min-w-0 space-y-6">
            <VerifyBanner />
            {children}
          </div>
        </div>
      </RequireAuth>
    </div>
  );
}
