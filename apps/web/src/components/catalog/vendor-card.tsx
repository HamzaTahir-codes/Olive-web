import { MapPin } from 'lucide-react';
import Link from 'next/link';
import { RatingStars } from '@/components/ui/rating-stars';
import { SmartImage } from '@/components/ui/smart-image';
import type { VendorPublic } from '@/lib/api/types';
import { countryName } from '@/lib/status';

export function VendorCard({ vendor }: { vendor: VendorPublic }) {
  return (
    <article className="group relative overflow-hidden rounded-lg border border-line bg-surface shadow-sm transition duration-base hover:-translate-y-0.5 hover:shadow-md motion-reduce:hover:translate-y-0">
      <div className="relative aspect-banner bg-surface-sunken">
        <SmartImage src={vendor.bannerUrl} alt="" fill sizes="(min-width: 1024px) 33vw, 100vw" className="object-cover" />
      </div>
      <div className="flex items-start gap-3 p-4">
        <span className="relative -mt-10 size-16 shrink-0 overflow-hidden rounded-pill bg-primary-subtle ring-4 ring-surface">
          <SmartImage src={vendor.logoUrl} alt="" fill sizes="64px" className="object-cover" />
        </span>
        <div className="min-w-0">
          <h3 className="font-sans text-base font-semibold text-fg">
            <Link href={`/store/${vendor.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
              {vendor.name}
            </Link>
          </h3>
          {vendor.country ? (
            <p className="flex items-center gap-1 text-xs text-fg-muted">
              <MapPin className="size-3" aria-hidden="true" /> {countryName(vendor.country)}
            </p>
          ) : null}
          <RatingStars value={vendor.ratingAvg} count={vendor.ratingCount} className="mt-1" />
          <span className="mt-2 inline-block text-sm font-medium text-link underline underline-offset-4">Visit store</span>
        </div>
      </div>
    </article>
  );
}
