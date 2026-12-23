'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { StoreProfileForm } from '@/components/dashboard/store-profile-form';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useVendorMe } from '@/lib/vendor';

export default function OnboardingProfilePage() {
  const router = useRouter();
  const { data: vendor, isLoading, isError } = useVendorMe();
  if (isLoading) return <Spinner className="mx-auto size-6" label="Loading your store…" />;
  if (isError || !vendor)
    return (
      <div className="text-center">
        <p className="text-fg-muted">Start by applying for a store.</p>
        <Button asChild className="mt-4">
          <Link href="/sell/apply">Apply</Link>
        </Button>
      </div>
    );
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-display-sm font-medium">Make your store feel like yours</h1>
        <p className="mt-1 text-sm text-fg-muted">Add a logo (square, at least 400 px) and a banner (4:1, at least 1600×400).</p>
      </div>
      <StoreProfileForm
        vendor={vendor}
        full={false}
        submitLabel="Continue"
        onSaved={() => router.push('/sell/payouts')}
        secondary={
          <>
            <Button asChild variant="secondary">
              <Link href="/sell/apply">Back</Link>
            </Button>
            <Link href="/sell/payouts" className="text-sm text-link underline underline-offset-4">
              Skip for now
            </Link>
          </>
        }
      />
    </div>
  );
}
