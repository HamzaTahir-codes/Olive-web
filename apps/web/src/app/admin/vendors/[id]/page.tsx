'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { VendorActions } from '@/components/dashboard/vendor-actions';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { SmartImage } from '@/components/ui/smart-image';
import { adminApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import type { AdminVendor, VendorStatus } from '@/lib/api/types';
import { formatDate, formatPriceRange } from '@/lib/format';
import { countryName, productStatus, vendorStatus } from '@/lib/status';
import { toast } from '@/lib/toast';

/** No GET /admin/vendors/:id in the API — resolve the vendor from the status lists. */
async function findVendor(id: string): Promise<AdminVendor | null> {
  const statuses: VendorStatus[] = ['PENDING', 'APPROVED', 'SUSPENDED', 'REJECTED'];
  for (const status of statuses) {
    for (let page = 1; page <= 10; page++) {
      const r = await adminApi.vendors({ status, page, limit: 100 });
      const hit = r.data.find((v) => v.id === id);
      if (hit) return hit;
      if (page >= r.meta.totalPages) break;
    }
  }
  return null;
}

export default function AdminVendorDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const { data: v, isLoading, isError } = useQuery({ queryKey: ['admin', 'vendors', 'detail', id], queryFn: () => findVendor(id) });
  const products = useQuery({ queryKey: ['admin', 'products', { vendorId: id }], queryFn: () => adminApi.products({ limit: 50, vendorId: id }), enabled: !!v });
  const [pct, setPct] = useState('');
  useEffect(() => {
    if (v) setPct(v.commissionPct === null || v.commissionPct === undefined ? '' : String(v.commissionPct));
  }, [v]);
  const saveCommission = useMutation({
    mutationFn: () => adminApi.updateVendor(id, { commissionPct: pct.trim() === '' ? null : Number(pct) }),
    onSuccess: () => {
      toast.success('Commission saved.');
      void qc.invalidateQueries({ queryKey: ['admin', 'vendors'] });
    },
    onError: (e) => toast.error("Couldn't save commission", { body: errorMessage(e) }),
  });

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError || !v) return <Alert variant="danger">Couldn&apos;t find this vendor.</Alert>;
  const pctInvalid = pct.trim() !== '' && !(Number(pct) >= 0 && Number(pct) <= 100);

  return (
    <div className="space-y-6">
      <Link href="/admin/vendors" className="inline-flex min-h-touch items-center gap-1 text-sm text-fg-muted hover:text-fg">
        <ChevronLeft className="size-4" aria-hidden="true" /> Vendors
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="font-display text-3xl font-medium">{v.name}</h1>
          <StatusBadge entry={vendorStatus[v.status]} />
        </div>
        <VendorActions vendor={v} size="md" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Storefront preview" />
          <div className="overflow-hidden rounded-lg border border-line">
            <div className="relative aspect-banner bg-surface-sunken">
              <SmartImage src={v.bannerUrl} alt="" fill sizes="800px" className="object-cover" />
            </div>
            <div className="flex gap-3 p-4">
              <span className="relative -mt-10 size-16 shrink-0 overflow-hidden rounded-pill bg-primary-subtle ring-4 ring-surface">
                <SmartImage src={v.logoUrl} alt="" fill sizes="64px" className="object-cover" />
              </span>
              <p className="whitespace-pre-line text-sm">{v.description || 'No description provided.'}</p>
            </div>
          </div>
          <h3 className="mt-6 font-sans text-base font-semibold">Products</h3>
          <ul className="mt-2 divide-y divide-line text-sm">
            {(products.data?.data ?? []).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                <span>{p.title}</span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums text-fg-muted">{formatPriceRange((p.variants ?? []).map((x) => x.priceCents))}</span>
                  <StatusBadge entry={productStatus[p.status]} />
                </span>
              </li>
            ))}
            {products.data && !products.data.data.length ? <li className="py-2 text-fg-muted">No products yet.</li> : null}
          </ul>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Application" />
            <dl className="space-y-2 text-sm">
              {[
                ['Owner', v.owner ? `${v.owner.name} (${v.owner.email})` : '—'],
                ['Account created', formatDate(v.owner?.createdAt)],
                ['Support email', v.supportEmail ?? '—'],
                ['Country', countryName(v.country) || '—'],
                ['Applied', formatDate(v.createdAt)],
                ['Stripe', v.payoutsEnabled ? 'Connected' : v.stripeAccountId ? 'Started' : 'Not connected'],
              ].map(([k, val]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-fg-muted">{k}</dt>
                  <dd className="text-right">{val}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card>
            <CardHeader title="Commission" />
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                if (!pctInvalid) saveCommission.mutate();
              }}
              className="space-y-3"
            >
              <Input label="Commission override (%)" inputMode="decimal" placeholder="Default 10%" value={pct} onChange={(e) => setPct(e.target.value)} error={pctInvalid ? 'Enter a number from 0 to 100.' : undefined} />
              <Button type="submit" variant="secondary" loading={saveCommission.isPending}>
                Save commission
              </Button>
            </form>
          </Card>
          <Card>
            <CardHeader title="Checklist" />
            <ul className="space-y-1 text-sm text-fg-muted">
              <li>☐ Store name &amp; description appropriate</li>
              <li>☐ Products are olive-related</li>
              <li>☐ Support email valid</li>
              <li>{v.payoutsEnabled ? '☑' : '☐'} Stripe connected (recommended)</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
