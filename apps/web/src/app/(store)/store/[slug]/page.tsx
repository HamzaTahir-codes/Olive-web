import { CheckCircle2, Mail, MapPin } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StoreProducts } from '@/components/catalog/store-products';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { RatingStars } from '@/components/ui/rating-stars';
import { SmartImage } from '@/components/ui/smart-image';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getVendor, getVendorProducts, getVendors } from '@/lib/api/server';
import { formatDate, formatNumber } from '@/lib/format';
import { countryName } from '@/lib/status';
import { JsonLd, breadcrumbLd } from '@/lib/seo';
import { SITE_URL } from '@/lib/utils';

export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  const { result } = await getVendors({ limit: 50 });
  return result.data.map((v) => ({ slug: v.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const v = await getVendor(slug).catch(() => null);
  if (!v) return { title: 'Store not available', robots: { index: false } };
  return {
    title: `${v.name} — olive grower`,
    description: (v.description ?? `Shop ${v.name} on Olivia Market.`).slice(0, 160),
    alternates: { canonical: `/store/${v.slug}` },
    openGraph: { title: v.name, images: v.bannerUrl ? [v.bannerUrl] : v.logoUrl ? [v.logoUrl] : undefined },
  };
}

export default async function VendorStorePage({ params }: Props) {
  const { slug } = await params;
  const vendor = await getVendor(slug);
  if (!vendor) notFound();
  const { result } = await getVendorProducts(slug, { sort: 'rating', limit: 24 });
  const since = vendor.createdAt ? new Date(vendor.createdAt).getFullYear() : null;

  return (
    <div>
      <JsonLd
        data={[
          breadcrumbLd([
            { name: 'Home', path: '/' },
            { name: 'Growers', path: '/growers' },
            { name: vendor.name, path: `/store/${vendor.slug}` },
          ]),
          {
            '@context': 'https://schema.org',
            '@type': 'Organization',
            name: vendor.name,
            url: `${SITE_URL}/store/${vendor.slug}`,
            logo: vendor.logoUrl ?? undefined,
          },
        ]}
      />
      <div className="relative aspect-[3/1] w-full bg-surface-sunken md:aspect-banner">
        <SmartImage src={vendor.bannerUrl} alt="" fill priority sizes="100vw" className="object-cover" />
      </div>
      <div className="mx-auto max-w-content px-4 md:px-6 lg:px-8">
        <div className="flex flex-col items-center gap-4 text-center md:flex-row md:items-end md:text-left">
          <span className="relative -mt-8 size-16 shrink-0 overflow-hidden rounded-pill bg-primary-subtle ring-4 ring-canvas md:-mt-12 md:size-24">
            <SmartImage src={vendor.logoUrl} alt={`${vendor.name} logo`} fill sizes="96px" className="object-cover" />
          </span>
          <div className="min-w-0 pb-1">
            <h1 className="text-display-md font-medium text-fg">{vendor.name}</h1>
            <p className="mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-fg-muted md:justify-start">
              <span className="inline-flex items-center gap-1 text-success-text">
                <CheckCircle2 className="size-4" aria-hidden="true" /> Verified grower
              </span>
              {vendor.country ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-4" aria-hidden="true" /> {countryName(vendor.country)}
                </span>
              ) : null}
              <RatingStars value={vendor.ratingAvg} count={vendor.ratingCount} />
              <span>{formatNumber(vendor.productCount ?? result.meta.total)} products</span>
              {since ? <span>Since {since}</span> : null}
            </p>
          </div>
        </div>
        <Breadcrumbs
          className="mt-4"
          items={[
            { label: 'Home', href: '/' },
            { label: 'Growers', href: '/growers' },
            { label: vendor.name },
          ]}
        />
        <Tabs defaultValue="products" className="mt-6 pb-16">
          <TabsList aria-label="Store sections">
            <TabsTrigger value="products">Products</TabsTrigger>
            <TabsTrigger value="about">About</TabsTrigger>
            <TabsTrigger value="reviews">Reviews</TabsTrigger>
          </TabsList>
          <TabsContent value="products">
            <StoreProducts slug={vendor.slug} vendorName={vendor.name} initial={result} />
          </TabsContent>
          <TabsContent value="about">
            <div className="max-w-prose space-y-4">
              <p className="whitespace-pre-line text-fg">{vendor.description || `${vendor.name} hasn't written their story yet.`}</p>
              {vendor.supportEmail ? (
                <p className="flex items-center gap-2 text-sm">
                  <Mail className="size-4 text-fg-muted" aria-hidden="true" />
                  <a href={`mailto:${vendor.supportEmail}`} className="text-link underline underline-offset-4">
                    {vendor.supportEmail}
                  </a>
                </p>
              ) : null}
              <p className="text-sm text-fg-muted">Ships in 2–3 business days from {countryName(vendor.country) || 'the grove'}.</p>
              {vendor.createdAt ? <p className="text-sm text-fg-muted">On Olivia Market since {formatDate(vendor.createdAt)}.</p> : null}
            </div>
          </TabsContent>
          <TabsContent value="reviews">
            <div className="max-w-prose">
              <p className="font-display text-5xl font-medium">{vendor.ratingAvg.toFixed(1)}</p>
              <RatingStars value={vendor.ratingAvg} count={vendor.ratingCount} size="lg" />
              <p className="mt-3 text-sm text-fg-muted">
                Average across all product reviews from verified buyers. Read individual reviews on each product page.
              </p>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
