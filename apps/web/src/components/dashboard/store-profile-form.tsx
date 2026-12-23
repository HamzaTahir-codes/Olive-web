'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/field';
import { SmartImage } from '@/components/ui/smart-image';
import { vendorApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import type { VendorMe } from '@/lib/api/types';
import { qk } from '@/lib/query-client';
import { COUNTRIES } from '@/lib/status';
import { toast } from '@/lib/toast';
import { ImageUploader } from './image-uploader';

/** Store profile editor (settings + onboarding step 2): logo/banner via presigned uploads → PATCH /vendor/me. */
export function StoreProfileForm({
  vendor,
  onSaved,
  submitLabel = 'Save changes',
  full = true,
  secondary,
}: {
  vendor: VendorMe;
  onSaved?: (v: VendorMe) => void;
  submitLabel?: string;
  full?: boolean;
  secondary?: React.ReactNode;
}) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    name: vendor.name,
    description: vendor.description ?? '',
    supportEmail: vendor.supportEmail ?? '',
    country: vendor.country ?? 'GR',
    logo: vendor.logoUrl ? [{ url: vendor.logoUrl, alt: '' }] : [],
    banner: vendor.bannerUrl ? [{ url: vendor.bannerUrl, alt: '' }] : [],
  });
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (p: Partial<typeof f>) => {
    setF((x) => ({ ...x, ...p }));
    setDirty(true);
  };
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const m = useMutation({
    mutationFn: () =>
      vendorApi.updateMe({
        ...(full ? { name: f.name.trim(), supportEmail: f.supportEmail.trim(), country: f.country } : {}),
        description: f.description.trim() || null,
        logoUrl: f.logo[0]?.url ?? null,
        bannerUrl: f.banner[0]?.url ?? null,
      }),
    onSuccess: (v) => {
      setDirty(false);
      qc.setQueryData(qk.vendorMe, v);
      toast.success('Store profile saved.');
      onSaved?.(v);
    },
    onError: (e) => toast.error("Couldn't save changes", { body: errorMessage(e) }),
  });

  const submit = () => {
    const e: Record<string, string> = {};
    if (full && f.name.trim().length < 2) e.name = 'Enter your store name.';
    if (full && !/^\S+@\S+\.\S+$/.test(f.supportEmail)) e.supportEmail = 'Enter an email like name@example.com.';
    setErrors(e);
    if (!Object.keys(e).length) m.mutate();
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="space-y-6"
    >
      {full ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Store name" value={f.name} onChange={(e) => set({ name: e.target.value })} error={errors.name} required />
          <Input label="Store URL" value={`olivia.market/store/${vendor.slug}`} readOnly hint="Your store address can't be changed after approval." />
          <Input label="Support email" type="email" value={f.supportEmail} onChange={(e) => set({ supportEmail: e.target.value })} error={errors.supportEmail} required />
          <Select label="Country" value={f.country} onChange={(e) => set({ country: e.target.value })} options={COUNTRIES.map((c) => ({ value: c.code, label: c.name }))} />
        </div>
      ) : null}
      <Textarea label="About your store" value={f.description} onChange={(e) => set({ description: e.target.value })} maxLength={2000} showCount rows={6} hint="Your grove, your process, what makes your harvest special." />
      <div className="grid gap-6 md:grid-cols-3">
        <div>
          <p className="mb-2 text-sm font-medium">Logo</p>
          <ImageUploader kind="logo" single value={f.logo} onChange={(logo) => set({ logo })} label="Logo" minEdge={400} aspect="aspect-square" />
        </div>
        <div className="md:col-span-2">
          <p className="mb-2 text-sm font-medium">Banner</p>
          <ImageUploader kind="banner" single value={f.banner} onChange={(banner) => set({ banner })} label="Banner" minEdge={1600} aspect="aspect-banner" />
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Preview</p>
        <div className="overflow-hidden rounded-lg border border-line bg-canvas">
          <div className="relative aspect-banner bg-surface-sunken">
            <SmartImage src={f.banner[0]?.url} alt="" fill sizes="600px" className="object-cover" />
          </div>
          <div className="flex items-end gap-3 px-4 pb-4">
            <span className="relative -mt-8 size-16 overflow-hidden rounded-pill bg-primary-subtle ring-4 ring-canvas">
              <SmartImage src={f.logo[0]?.url} alt="" fill sizes="64px" className="object-cover" />
            </span>
            <p className="font-display text-xl">{f.name}</p>
          </div>
        </div>
      </div>
      <div className="sticky bottom-4 flex flex-wrap items-center justify-end gap-3 rounded-lg border border-line bg-surface-raised p-3 shadow-sm">
        {dirty ? <span className="mr-auto text-sm text-fg-muted">Unsaved changes</span> : null}
        {secondary}
        <Button type="submit" loading={m.isPending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
