'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ChevronLeft, Circle, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Input, Select, Textarea } from '@/components/ui/field';
import { catalogApi, vendorApi } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/client';
import type { Category, ProductStatus, VariantInput, VendorProduct } from '@/lib/api/types';
import { centsToDollarsInput, dollarsToCents } from '@/lib/format';
import { productStatus } from '@/lib/status';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { useVendorMe } from '@/lib/vendor';
import { ImageUploader, type UploadedImage } from './image-uploader';

interface VariantRow {
  key: string;
  id?: string;
  name: string;
  sku: string;
  price: string;
  compareAt: string;
  stock: string;
  weight: string;
  isActive: boolean;
}

interface FormState {
  title: string;
  description: string;
  origin: string;
  categoryId: string;
  tags: string;
  status: ProductStatus;
  images: UploadedImage[];
  variants: VariantRow[];
}

let rowSeq = 0;
const newRow = (): VariantRow => ({ key: `row-${++rowSeq}`, name: '', sku: '', price: '', compareAt: '', stock: '0', weight: '', isActive: true });

function fromProduct(p: VendorProduct): FormState {
  return {
    title: p.title,
    description: p.description ?? '',
    origin: p.origin ?? '',
    categoryId: p.categoryId ?? p.category?.id ?? '',
    tags: (p.tags ?? []).join(', '),
    status: p.status,
    images: (p.images ?? []).map((i) => ({ url: i.url, alt: i.alt ?? '' })),
    variants: (p.variants ?? []).map((v) => ({
      key: v.id,
      id: v.id,
      name: v.name,
      sku: v.sku,
      price: centsToDollarsInput(v.priceCents),
      compareAt: centsToDollarsInput(v.compareAtCents ?? null),
      stock: String(v.stock),
      weight: v.weightGrams ? String(v.weightGrams) : '',
      isActive: v.isActive,
    })),
  };
}

function flatten(nodes: Category[], depth = 0): { value: string; label: string }[] {
  return nodes.flatMap((c) => [{ value: c.id, label: `${depth ? `${'— '.repeat(depth)}` : ''}${c.name}` }, ...flatten(c.children ?? [], depth + 1)]);
}

type Errors = Partial<Record<string, string>>;

function validate(f: FormState): Errors {
  const e: Errors = {};
  if (f.title.trim().length < 2) e.title = 'Enter a product title.';
  if (!f.categoryId) e.categoryId = 'Choose a category.';
  if (f.description.trim().length > 0 && f.description.trim().length < 20) e.description = 'Tell customers a bit more (at least 20 characters).';
  const skus = new Set<string>();
  f.variants.forEach((v, i) => {
    if (!v.name.trim()) e[`v${i}.name`] = 'Enter a variant name.';
    const price = dollarsToCents(v.price);
    if (!price || price <= 0) e[`v${i}.price`] = 'Enter a price greater than $0.';
    const cmp = v.compareAt ? dollarsToCents(v.compareAt) : null;
    if (v.compareAt && (!cmp || (price && cmp <= price))) e[`v${i}.compareAt`] = 'Compare-at price must be higher than the price.';
    if (!/^\d+$/.test(v.stock.trim())) e[`v${i}.stock`] = 'Enter a whole number.';
    const sku = v.sku.trim().toUpperCase();
    if (sku && skus.has(sku)) e[`v${i}.sku`] = 'This SKU is already used by another variant.';
    if (sku) skus.add(sku);
  });
  if (f.variants.length === 0) e.variants = 'Add at least one variant.';
  return e;
}

function toVariantInput(v: VariantRow): VariantInput {
  return {
    name: v.name.trim(),
    sku: v.sku.trim() ? v.sku.trim().toUpperCase() : (undefined as unknown as string),
    priceCents: dollarsToCents(v.price) ?? 0,
    compareAtCents: v.compareAt ? dollarsToCents(v.compareAt) : null,
    stock: parseInt(v.stock, 10) || 0,
    weightGrams: v.weight ? parseInt(v.weight, 10) || 0 : 0,
    isActive: v.isActive,
  };
}

export function ProductEditor({ productId }: { productId?: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const isNew = !productId;
  const { data: vendor } = useVendorMe();
  const cats = useQuery({ queryKey: ['categories'], queryFn: catalogApi.categories, staleTime: 300_000 });
  const existing = useQuery({ queryKey: ['vendor', 'product', productId], queryFn: () => vendorApi.product(productId!), enabled: !isNew });
  const [form, setForm] = useState<FormState>(() => ({
    title: '',
    description: '',
    origin: '',
    categoryId: '',
    tags: '',
    status: 'DRAFT',
    images: [],
    variants: [newRow()],
  }));
  const [loaded, setLoaded] = useState(isNew);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (existing.data && !loaded) {
      setForm(fromProduct(existing.data));
      setLoaded(true);
    }
  }, [existing.data, loaded]);

  // Unsaved changes guard (tab close / reload).
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const patch = (p: Partial<FormState>) => {
    setForm((f) => ({ ...f, ...p }));
    setDirty(true);
  };
  const patchVariant = (i: number, p: Partial<VariantRow>) =>
    patch({ variants: form.variants.map((v, k) => (k === i ? { ...v, ...p } : v)) });

  const approved = vendor?.status === 'APPROVED';
  const hasActiveVariant = form.variants.some((v) => v.isActive && (dollarsToCents(v.price) ?? 0) > 0);
  const checklist = [
    { ok: approved, label: 'Store approved' },
    { ok: hasActiveVariant, label: 'At least one active variant' },
    { ok: form.images.length > 0, label: 'At least one image (recommended)' },
  ];
  const canPublish = approved && hasActiveVariant;
  const categoryOptions = useMemo(() => flatten(cats.data ?? []), [cats.data]);

  const save = useMutation({
    mutationFn: async (f: FormState) => {
      const base = {
        title: f.title.trim(),
        description: f.description.trim(),
        origin: f.origin.trim() || null,
        categoryId: f.categoryId,
        tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 20),
        status: f.status,
        images: f.images.map((im, i) => ({ url: im.url, alt: im.alt || f.title, sortOrder: i })),
      };
      if (isNew) {
        return vendorApi.createProduct({ ...base, variants: f.variants.map(toVariantInput) });
      }
      const prev = existing.data!;
      // Variants first (so publishing sees active variants), then product fields.
      const keep = new Set(f.variants.filter((v) => v.id).map((v) => v.id!));
      for (const old of prev.variants ?? []) if (!keep.has(old.id)) await vendorApi.deleteVariant(old.id);
      for (const v of f.variants) {
        const input = toVariantInput(v);
        if (v.id) await vendorApi.updateVariant(v.id, input);
        else await vendorApi.addVariant(prev.id, input);
      }
      return vendorApi.updateProduct(prev.id, base);
    },
    onSuccess: (p, f) => {
      setDirty(false);
      void qc.invalidateQueries({ queryKey: ['vendor', 'products'] });
      void qc.invalidateQueries({ queryKey: ['vendor', 'product', p.id] });
      if (f.status === 'ACTIVE')
        toast.success(`${p.title} published`, { body: 'It is live on your store.', action: { label: 'View on store', href: `/products/${p.slug}` } });
      else toast.success(isNew ? 'Product created as a draft.' : 'Draft saved.');
      if (isNew) router.replace(`/vendor/products/${p.id}`);
      else {
        setLoaded(false);
        void existing.refetch();
      }
    },
    onError: (e) => {
      if (isApiError(e)) {
        const fe = e.fieldErrors();
        if (e.code === 'SKU_TAKEN' || /sku/i.test(e.message)) fe['v0.sku'] = 'This SKU is already used by another product.';
        if (Object.keys(fe).length) setErrors((x) => ({ ...x, ...fe }));
        if (e.code === 'VENDOR_NOT_APPROVED') setServerError('Your store must be approved before products can be published. Save as a draft for now.');
        else setServerError(errorMessage(e));
      } else setServerError(errorMessage(e));
      toast.error("Couldn't save changes", { body: errorMessage(e) });
    },
  });

  const onSave = () => {
    setServerError(null);
    const e = validate(form);
    if (form.status === 'ACTIVE' && !canPublish) e.status = 'Publishing needs an approved store and at least one active variant.';
    setErrors(e);
    if (Object.keys(e).length) {
      const first = Object.keys(e)[0]!;
      const el = document.getElementById(`pe-${first.replace('.', '-')}`);
      el?.focus();
      return;
    }
    save.mutate(form);
  };

  if (!isNew && existing.isLoading) return <p className="text-sm text-fg-muted">Loading product…</p>;
  if (!isNew && existing.isError)
    return (
      <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => existing.refetch()}>Try again</Button>}>
        Couldn&apos;t load this product.
      </Alert>
    );

  const errCount = Object.keys(errors).length;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
      className="space-y-6"
    >
      <div className="sticky top-16 z-raised -mx-4 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6 lg:-mx-8 lg:px-8">
        <div className="min-w-0">
          <Link href="/vendor/products" className="inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
            <ChevronLeft className="size-4" aria-hidden="true" /> Products
          </Link>
          <div className="flex items-center gap-2">
            <h1 className="truncate font-display text-2xl font-medium">{isNew ? 'New product' : form.title || 'Untitled product'}</h1>
            {!isNew ? <StatusBadge entry={productStatus[existing.data?.status ?? form.status]} /> : null}
          </div>
          <p className="text-xs text-fg-muted" aria-live="polite">
            {save.isPending ? 'Saving…' : dirty ? 'Unsaved changes' : !isNew ? 'All changes saved' : ''}
          </p>
        </div>
        <div className="flex gap-2">
          {!isNew && existing.data?.status === 'ACTIVE' ? (
            <Button asChild variant="secondary">
              <Link href={`/products/${existing.data.slug}`} target="_blank">
                Preview
              </Link>
            </Button>
          ) : null}
          <Button type="submit" loading={save.isPending}>
            Save product
          </Button>
        </div>
      </div>

      {errCount > 1 ? (
        <Alert variant="danger" live title={`There are ${errCount} problems with this form.`}>
          <ul className="list-inside list-disc">
            {Object.entries(errors).map(([k, v]) => (
              <li key={k}>
                <a href={`#pe-${k.replace('.', '-')}`} className="underline">
                  {v}
                </a>
              </li>
            ))}
          </ul>
        </Alert>
      ) : null}
      {serverError ? (
        <Alert variant="danger" live>
          {serverError}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <Card>
            <CardHeader title="Basics" />
            <div className="space-y-4">
              <Input id="pe-title" label="Title" required value={form.title} onChange={(e) => patch({ title: e.target.value })} error={errors.title} maxLength={160} />
              <Textarea
                id="pe-description"
                label="Description"
                value={form.description}
                onChange={(e) => patch({ description: e.target.value })}
                error={errors.description}
                maxLength={5000}
                showCount
                rows={6}
              />
              <Input id="pe-origin" label="Origin" placeholder="Kalamata, Greece" value={form.origin} onChange={(e) => patch({ origin: e.target.value })} />
            </div>
          </Card>

          <Card>
            <CardHeader title="Images" description="The first image is the cover. Use 4:5 photos, at least 1200 px." />
            <ImageUploader value={form.images} onChange={(images) => patch({ images })} />
          </Card>

          <Card>
            <CardHeader title="Variants" description="Sizes or formats customers can choose. Prices in dollars." />
            {errors.variants ? <p className="mb-2 text-xs text-danger-text">{errors.variants}</p> : null}
            <div className="space-y-4">
              {form.variants.map((v, i) => {
                const n = i === 0 ? '' : ` (variant ${i + 1})`;
                const err = (f: string) => errors[`v${i}.${f}`];
                return (
                  <fieldset key={v.key} className="rounded-lg border border-line p-4">
                    <legend className="px-1 text-sm font-medium text-fg-muted">Option {i + 1}</legend>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                      <Input id={`pe-v${i}-name`} label={`Variant name${n}`} placeholder="500g" containerClassName="lg:col-span-2" value={v.name} onChange={(e) => patchVariant(i, { name: e.target.value })} error={err('name')} />
                      <Input id={`pe-v${i}-sku`} label={`SKU${n}`} placeholder="Auto" containerClassName="lg:col-span-2" value={v.sku} onChange={(e) => patchVariant(i, { sku: e.target.value })} error={err('sku')} className="font-mono uppercase" />
                      <Input id={`pe-v${i}-stock`} label={`Stock${n}`} inputMode="numeric" containerClassName="lg:col-span-2" value={v.stock} onChange={(e) => patchVariant(i, { stock: e.target.value })} error={err('stock')} className="text-right tabular-nums" />
                      <Input id={`pe-v${i}-price`} label={`Price${n}`} prefixText="$" inputMode="decimal" containerClassName="lg:col-span-2" value={v.price} onChange={(e) => patchVariant(i, { price: e.target.value })} error={err('price')} className="text-right tabular-nums" />
                      <Input id={`pe-v${i}-compareAt`} label={`Compare-at price${n}`} prefixText="$" inputMode="decimal" containerClassName="lg:col-span-2" value={v.compareAt} onChange={(e) => patchVariant(i, { compareAt: e.target.value })} error={err('compareAt')} className="text-right tabular-nums" />
                      <Input id={`pe-v${i}-weight`} label={`Weight in grams${n}`} inputMode="numeric" containerClassName="lg:col-span-2" value={v.weight} onChange={(e) => patchVariant(i, { weight: e.target.value })} className="text-right tabular-nums" />
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <label className="flex min-h-touch items-center gap-2 text-sm">
                        <input type="checkbox" className="size-5 accent-[rgb(var(--color-primary))]" checked={v.isActive} onChange={(e) => patchVariant(i, { isActive: e.target.checked })} />
                        Available for sale
                      </label>
                      {form.variants.length > 1 ? (
                        <Button variant="danger-ghost" size="sm" onClick={() => patch({ variants: form.variants.filter((_, k) => k !== i) })}>
                          <Trash2 className="size-4" aria-hidden="true" /> Remove
                        </Button>
                      ) : null}
                    </div>
                  </fieldset>
                );
              })}
              <Button variant="secondary" onClick={() => patch({ variants: [...form.variants, newRow()] })}>
                <Plus className="size-4" aria-hidden="true" /> Add another option
              </Button>
            </div>
          </Card>
        </div>

        <div className="order-first space-y-6 lg:order-none lg:col-span-4">
          <Card>
            <CardHeader title="Status" />
            <Select
              id="pe-status"
              label="Status"
              value={form.status}
              onChange={(e) => patch({ status: e.target.value as ProductStatus })}
              error={errors.status}
              options={[
                { value: 'DRAFT', label: 'Draft' },
                { value: 'ACTIVE', label: 'Active', disabled: !approved },
                { value: 'ARCHIVED', label: 'Archived' },
              ]}
              disabled={existing.data?.status === 'BLOCKED'}
            />
            {existing.data?.status === 'BLOCKED' ? (
              <Alert variant="danger" className="mt-3">
                This product was blocked by moderators{existing.data.blockedReason ? `: ${existing.data.blockedReason}` : '.'} Contact support to appeal.
              </Alert>
            ) : null}
            <ul className="mt-4 space-y-1 text-sm" aria-label="Publishing checklist">
              {checklist.map((c) => (
                <li key={c.label} className={cn('flex items-center gap-2', c.ok ? 'text-success-text' : 'text-fg-muted')}>
                  {c.ok ? <CheckCircle2 className="size-4" aria-hidden="true" /> : <Circle className="size-4" aria-hidden="true" />}
                  {c.label}
                  <span className="sr-only">{c.ok ? ' (done)' : ' (missing)'}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Organization" />
            <div className="space-y-4">
              <Select
                id="pe-categoryId"
                label="Category"
                required
                value={form.categoryId}
                onChange={(e) => patch({ categoryId: e.target.value })}
                error={errors.categoryId}
                placeholder={cats.isLoading ? 'Loading categories…' : 'Choose a category'}
                options={categoryOptions}
              />
              <Input id="pe-tags" label="Tags" hint="Comma-separated, e.g. organic, pdo, gift" value={form.tags} onChange={(e) => patch({ tags: e.target.value })} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Search preview" />
            <div className="space-y-1 text-sm">
              <p className="truncate text-info-text">{form.title || 'Product title'} — {vendor?.name ?? 'Your store'}</p>
              <p className="truncate text-xs text-success-text">olivia.market/products/{existing.data?.slug ?? 'your-product'}</p>
              <p className="line-clamp-2 text-xs text-fg-muted">{form.description || 'Your description appears here.'}</p>
            </div>
          </Card>
        </div>
      </div>
    </form>
  );
}
