'use client';

import { Copy, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { StatusBadge } from '@/components/ui/badge';
import { SmartImage } from '@/components/ui/smart-image';
import type { CheckoutAddressInput, Order, OrderItem, VendorOrder, VendorOrderStatus } from '@/lib/api/types';
import { formatPrice } from '@/lib/format';
import { countryName, vendorOrderStatus } from '@/lib/status';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';

export function itemImage(it: OrderItem) {
  return it.imageUrl ?? it.product?.imageUrl ?? null;
}
export function itemSlug(it: OrderItem) {
  return it.productSlug ?? it.product?.slug ?? null;
}

export function AddressBlock({ address }: { address?: CheckoutAddressInput | null }) {
  if (!address) return <p className="text-sm text-fg-muted">—</p>;
  return (
    <address className="text-sm not-italic text-fg">
      {address.name ? <span className="block font-medium">{address.name}</span> : null}
      <span className="block">{address.line1}</span>
      {address.line2 ? <span className="block">{address.line2}</span> : null}
      <span className="block">
        {address.city}
        {address.state ? `, ${address.state}` : ''} {address.postalCode}
      </span>
      <span className="block">{countryName(address.country)}</span>
      {address.phone ? <span className="block text-fg-muted">{address.phone}</span> : null}
    </address>
  );
}

export function Totals({ o, className }: { o: Pick<Order, 'subtotalCents' | 'shippingCents' | 'discountCents' | 'taxCents' | 'totalCents'>; className?: string }) {
  const rows: [string, number, boolean?][] = [
    ['Subtotal', o.subtotalCents],
    ['Shipping', o.shippingCents],
  ];
  if (o.discountCents) rows.push(['Discount', -o.discountCents]);
  rows.push(['Tax', o.taxCents]);
  return (
    <dl className={cn('space-y-2 text-sm', className)}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between">
          <dt className="text-fg-muted">{k}</dt>
          <dd className={cn('tabular-nums', v < 0 && 'text-success-text')}>{v < 0 ? `−${formatPrice(-v)}` : formatPrice(v)}</dd>
        </div>
      ))}
      <div className="flex justify-between border-t border-line pt-2 text-base font-semibold">
        <dt>Total</dt>
        <dd className="tabular-nums">{formatPrice(o.totalCents)}</dd>
      </div>
    </dl>
  );
}

export function ItemRow({ it, action }: { it: OrderItem; action?: React.ReactNode }) {
  const slug = itemSlug(it);
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="relative size-16 shrink-0 overflow-hidden rounded-md bg-surface-sunken">
        <SmartImage src={itemImage(it)} alt="" fill sizes="64px" className="object-cover" />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        {slug ? (
          <Link href={`/products/${slug}`} className="font-medium text-fg hover:underline">
            {it.productTitle}
          </Link>
        ) : (
          <p className="font-medium text-fg">{it.productTitle}</p>
        )}
        <p className="text-fg-muted">
          {it.variantName} · ×{it.quantity}
        </p>
      </div>
      <p className="text-sm font-medium tabular-nums">{formatPrice(it.priceCents * it.quantity)}</p>
      {action}
    </li>
  );
}

const STEPS: VendorOrderStatus[] = ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED'];

export function PackageTimeline({ status }: { status: VendorOrderStatus }) {
  if (status === 'CANCELLED') return <p className="text-sm text-fg-muted">This package was cancelled.</p>;
  const idx = STEPS.indexOf(status);
  const labels = ['Placed', 'Processing', 'Shipped', 'Delivered'];
  return (
    <ol className="flex items-center gap-2 text-xs" aria-label="Package progress">
      {labels.map((l, i) => (
        <li key={l} className="flex flex-1 items-center gap-2 last:flex-none">
          <span className={cn('size-3 shrink-0 rounded-pill', i <= idx ? 'bg-primary' : 'border border-line-strong')} aria-hidden="true" />
          <span className={cn(i <= idx ? 'text-fg' : 'text-fg-muted')}>
            {l}
            <span className="sr-only">{i <= idx ? ' (done)' : ''}</span>
          </span>
          {i < labels.length - 1 ? <span className={cn('h-px flex-1', i < idx ? 'bg-primary' : 'bg-line')} aria-hidden="true" /> : null}
        </li>
      ))}
    </ol>
  );
}

export function trackingUrl(carrier?: string | null, n?: string | null) {
  if (!n) return null;
  const c = (carrier ?? '').toUpperCase();
  if (c === 'USPS') return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(n)}`;
  if (c === 'UPS') return `https://www.ups.com/track?tracknum=${encodeURIComponent(n)}`;
  if (c === 'FEDEX') return `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(n)}`;
  if (c === 'DHL') return `https://www.dhl.com/en/express/tracking.html?AWB=${encodeURIComponent(n)}`;
  return null;
}

export function Tracking({ carrier, number }: { carrier?: string | null; number?: string | null }) {
  if (!number) return null;
  const url = trackingUrl(carrier, number);
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-fg-muted">{carrier ?? 'Carrier'}</span>
      <span className="font-mono">{number}</span>
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-link underline underline-offset-4">
          Track <ExternalLink className="size-3" aria-hidden="true" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      ) : null}
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(number);
          toast.success('Copied to clipboard.');
        }}
        className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-fg-muted hover:bg-fg/5 hover:text-fg"
      >
        <Copy className="size-3.5" aria-hidden="true" /> Copy
        <span className="sr-only"> tracking number</span>
      </button>
    </p>
  );
}

/** One VendorOrder package for customer/admin views. */
export function PackageCard({ vo, index, count, itemAction }: { vo: VendorOrder; index: number; count: number; itemAction?: (it: OrderItem) => React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-surface p-4 md:p-6" aria-label={`Package ${index + 1} of ${count}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-sans text-base font-semibold">
          Package {index + 1}
          {vo.vendor ? (
            <>
              {' · '}
              <Link href={`/store/${vo.vendor.slug}`} className="hover:underline">
                {vo.vendor.name}
              </Link>
            </>
          ) : null}
        </h3>
        <StatusBadge entry={vendorOrderStatus[vo.status]} />
      </div>
      <div className="mt-4 space-y-3">
        <PackageTimeline status={vo.status} />
        <Tracking carrier={vo.carrier} number={vo.trackingNumber} />
      </div>
      <ul className="mt-2 divide-y divide-line">
        {vo.items.map((it) => (
          <ItemRow key={it.id} it={it} action={itemAction?.(it)} />
        ))}
      </ul>
    </section>
  );
}

/** Orders may come with vendorOrders (preferred) or a flat items list. */
export function packagesOf(o: Order): VendorOrder[] {
  if (o.vendorOrders?.length) return o.vendorOrders;
  if (o.items?.length)
    return [{ id: 'all', status: o.status === 'DELIVERED' ? 'DELIVERED' : o.status === 'SHIPPED' ? 'SHIPPED' : 'PROCESSING', subtotalCents: o.subtotalCents, items: o.items }];
  return [];
}
