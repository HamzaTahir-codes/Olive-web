import { CheckCircle2 } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { RailGrid, TabbedRail } from '@/components/catalog/product-rail';
import { VendorCard } from '@/components/catalog/vendor-card';
import { Button } from '@/components/ui/button';
import { SmartImage } from '@/components/ui/smart-image';
import { getCategories, getProducts, getVendors } from '@/lib/api/server';
import { media } from '@olivia/design-tokens';

export const revalidate = 60;

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

const HERO = 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=1600&q=75';
const EDITORIAL = 'https://images.unsplash.com/photo-1452251889946-8ff5ea7b27ab?w=1200&q=75';
const FALLBACK_TILE = 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=900&q=70';

export default async function HomePage() {
  const [categories, newest, top, vendors, gifts] = await Promise.all([
    getCategories(),
    getProducts({ sort: 'newest', limit: 10 }, 60),
    getProducts({ sort: 'rating', limit: 10 }, 60),
    getVendors({ limit: 3 }),
    getProducts({ category: 'gift-sets', limit: 4 }, 60),
  ]);
  const cats = categories ?? [];
  const onSale = [...newest.result.data, ...top.result.data]
    .filter((p, i, arr) => p.compareAtCents && p.compareAtCents > p.priceCents && arr.findIndex((x) => x.id === p.id) === i)
    .slice(0, 10);
  const apiDown = !newest.ok && !top.ok;

  return (
    <>
      {/* Hero */}
      <section className="mx-auto max-w-content px-4 pt-6 md:px-6 lg:px-8 lg:pt-10">
        <div className="grid items-center gap-8 md:grid-cols-2 lg:grid-cols-12">
          <div className="order-2 md:order-1 lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-fg-muted">From grove to table</p>
            <h1 className="mt-3 text-display-xl font-medium text-fg">Olives &amp; oil, straight from the growers.</h1>
            <p className="mt-4 max-w-prose text-lg text-fg-muted">Small-batch producers from Greece, Italy, Spain &amp; beyond.</p>
            <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
              <Button asChild variant="accent" size="lg" className="w-full sm:w-auto">
                <Link href="/categories/extra-virgin-olive-oil">Shop extra virgin oil</Link>
              </Button>
              <Link href="/growers" className="inline-flex min-h-touch items-center text-sm font-medium text-link underline underline-offset-4 hover:text-link-hover">
                Meet the growers →
              </Link>
            </div>
          </div>
          <div className="relative order-1 aspect-product max-h-[60svh] w-full overflow-hidden rounded-2xl bg-surface-sunken md:order-2 md:aspect-[4/3] md:max-h-none lg:col-span-7 lg:aspect-hero">
            <SmartImage src={HERO} alt="Golden olive oil being poured over fresh olives" fill priority fetchPriority="high" sizes="(min-width: 1024px) 58vw, (min-width: 768px) 50vw, 100vw" className="object-cover" />
          </div>
        </div>
      </section>

      {/* Trust strip */}
      <section aria-label="Why Olivia Market" className="mx-auto mt-10 max-w-content px-4 md:px-6 lg:px-8">
        <ul className="grid grid-cols-1 gap-3 rounded-lg border border-line bg-surface p-4 text-sm text-fg sm:grid-cols-2 lg:grid-cols-4">
          {['Direct from 40+ growers', 'Harvest-dated oils', 'Secure checkout by Stripe', 'Free shipping options'].map((t) => (
            <li key={t} className="flex items-center gap-2">
              <CheckCircle2 className="size-5 text-success-text" aria-hidden="true" /> {t}
            </li>
          ))}
        </ul>
      </section>

      {/* Categories */}
      <section aria-labelledby="cat-h" className="mx-auto max-w-content px-4 py-12 md:px-6 md:py-16 lg:px-8">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 id="cat-h" className="text-display-sm font-medium">Shop by category</h2>
          <Link href="/shop" className="text-sm font-medium text-link underline underline-offset-4">
            All products →
          </Link>
        </div>
        {cats.length ? (
          <ul className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 scrollbar-none md:mx-0 md:grid md:grid-cols-4 md:px-0 xl:grid-cols-8">
            {cats.map((c, i) => (
              <li key={c.id} className="w-[140px] shrink-0 snap-start md:w-auto">
                <Link href={`/categories/${c.slug}`} className="group relative block overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                  <span className="relative block aspect-category bg-surface-sunken">
                    <SmartImage src={c.imageUrl ?? FALLBACK_TILE} alt="" fill sizes={media.sizes.categoryTile} priority={i < 4} className="object-cover transition-transform duration-slow group-hover:scale-105 motion-reduce:group-hover:scale-100" />
                  </span>
                  <span className="absolute inset-0 bg-gradient-to-t from-olive-950/80 via-olive-950/20 to-transparent" aria-hidden="true" />
                  <span className="absolute inset-x-2 bottom-2 text-sm font-semibold text-white">{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">Categories are loading slowly right now. <Link href="/shop" className="text-link underline">Browse all products</Link>.</p>
        )}
      </section>

      {/* Product rails */}
      <section aria-labelledby="new-h" className="mx-auto max-w-content px-4 pb-12 md:px-6 md:pb-16 lg:px-8">
        <h2 id="new-h" className="mb-4 text-display-sm font-medium">New harvest</h2>
        {apiDown ? (
          <p className="rounded-lg border border-line bg-surface p-6 text-sm text-fg-muted">
            Couldn&apos;t load products right now. <Link href="/shop" className="text-link underline">Try the shop</Link>.
          </p>
        ) : (
          <TabbedRail
            tabs={[
              { value: 'new', label: 'New', products: newest.result.data, href: '/shop?sort=newest' },
              { value: 'best', label: 'Bestsellers', products: top.result.data, href: '/shop?sort=rating' },
              { value: 'sale', label: 'On sale', products: onSale, href: '/shop' },
            ]}
          />
        )}
      </section>

      {/* Editorial */}
      <section className="mx-auto max-w-content px-4 pb-12 md:px-6 md:pb-16 lg:px-8">
        <div className="grid items-center gap-8 overflow-hidden rounded-2xl bg-surface md:grid-cols-2">
          <div className="relative aspect-product md:aspect-square">
            <SmartImage src={EDITORIAL} alt="Olive grove in afternoon light" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
          </div>
          <div className="p-6 md:p-10">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-fg-muted">The tasting room</p>
            <h2 className="mt-2 text-display-sm font-medium">How to taste olive oil like a pro</h2>
            <p className="mt-3 text-fg-muted">
              Warm a spoonful in your hand, breathe in the green, then sip and slurp. Bitterness and a peppery catch at the back of the throat are
              signs of a fresh, polyphenol-rich oil.
            </p>
            <Link href="/categories/extra-virgin-olive-oil" className="mt-4 inline-flex min-h-touch items-center text-sm font-medium text-link underline underline-offset-4">
              Shop early-harvest oils →
            </Link>
          </div>
        </div>
      </section>

      {/* Growers */}
      {vendors.result.data.length ? (
        <section aria-labelledby="growers-h" className="mx-auto max-w-content px-4 pb-12 md:px-6 md:pb-16 lg:px-8">
          <div className="mb-6 flex items-end justify-between">
            <h2 id="growers-h" className="text-display-sm font-medium">Featured growers</h2>
            <Link href="/growers" className="text-sm font-medium text-link underline underline-offset-4">
              All growers →
            </Link>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {vendors.result.data.slice(0, 3).map((v) => (
              <VendorCard key={v.id} vendor={v} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Gift sets */}
      {gifts.result.data.length ? (
        <section aria-labelledby="gift-h" className="bg-canvas-subtle py-12 md:py-16">
          <div className="mx-auto grid max-w-content gap-8 px-4 md:px-6 lg:grid-cols-4 lg:px-8">
            <div>
              <h2 id="gift-h" className="text-display-sm font-medium">Gifts that taste like somewhere</h2>
              <p className="mt-3 text-fg-muted">Curated boxes from family groves, wrapped and ready to send.</p>
              <Link href="/categories/gift-sets" className="mt-4 inline-flex min-h-touch items-center text-sm font-medium text-link underline underline-offset-4">
                Shop gift sets →
              </Link>
            </div>
            <div className="lg:col-span-3">
              <RailGrid products={gifts.result.data} />
            </div>
          </div>
        </section>
      ) : null}

      {/* Sell with us */}
      <section className="mx-auto max-w-content px-4 py-12 md:px-6 md:py-16 lg:px-8">
        <div className="flex flex-col items-start gap-6 rounded-2xl bg-primary p-8 text-primary-fg md:flex-row md:items-center md:justify-between md:p-12">
          <div>
            <h2 className="text-display-sm font-medium">Grow your olive business with us.</h2>
            <p className="mt-2 opacity-90">Open a store in minutes. We handle payments, you keep 90%.</p>
          </div>
          <Button asChild variant="accent" size="lg">
            <Link href="/sell">Start selling</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
