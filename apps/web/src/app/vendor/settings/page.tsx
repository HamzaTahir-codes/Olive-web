'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { PageHeader } from '@/components/dashboard/shell';
import { StoreProfileForm } from '@/components/dashboard/store-profile-form';
import { StripeConnectCard } from '@/components/dashboard/stripe-connect';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from '@/lib/toast';
import { useVendorMe } from '@/lib/vendor';

export default function VendorSettingsPage() {
  const { data: vendor } = useVendorMe();
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('stripe') === 'connected') toast.success("Payouts connected. You're ready to get paid.");
  }, []);
  if (!vendor) return null;
  return (
    <>
      <PageHeader title="Store settings" />
      <Tabs defaultValue="profile">
        <TabsList aria-label="Settings sections">
          <TabsTrigger value="profile">Store profile</TabsTrigger>
          <TabsTrigger value="payouts">Payouts</TabsTrigger>
          <TabsTrigger value="shipping">Shipping</TabsTrigger>
          <TabsTrigger value="account">Account</TabsTrigger>
        </TabsList>
        <TabsContent value="profile">
          <StoreProfileForm vendor={vendor} />
        </TabsContent>
        <TabsContent value="payouts">
          <Card>
            <StripeConnectCard />
          </Card>
        </TabsContent>
        <TabsContent value="shipping">
          <Alert variant="info" title="Shipping rates are set by the marketplace for now.">
            Per-store shipping rates and policies are coming soon. Customers see &ldquo;Ships in 2–3 business days&rdquo; on your products.
          </Alert>
        </TabsContent>
        <TabsContent value="account">
          <Card>
            <p className="text-sm">
              Manage your name, password and email in{' '}
              <Link href="/account/profile" className="text-link underline underline-offset-4">
                your account
              </Link>
              .
            </p>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
