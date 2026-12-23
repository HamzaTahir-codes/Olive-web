import { BadgePercent, ChevronDown, Landmark, Users } from 'lucide-react';
import type { Metadata } from 'next';
import { FeeCalculator, StartSellingButton } from '@/components/sell/start-selling';
import { SmartImage } from '@/components/ui/smart-image';

export const metadata: Metadata = {
  title: 'Sell with us',
  description: 'Open your olive store in minutes. We handle payments, you keep 90%.',
  alternates: { canonical: '/sell' },
};

const faqs = [
  ['Who can sell?', 'Growers, mills and makers of olive products — oils, table olives, tapenades, olive wood and soap. We review every application.'],
  ['What does it cost?', 'No monthly fee. A flat 10% marketplace commission on each sale, which covers payment processing.'],
  ['How do payouts work?', 'Payouts go to your bank via Stripe Connect, every 7 days for delivered orders.'],
  ['How long does approval take?', 'Usually 1–2 business days. You can prepare products as drafts while you wait.'],
  ['Do I handle shipping?', 'Yes — you pack and ship your own orders and add tracking in your dashboard. Customers see each grower ship separately.'],
];

export default function SellPage() {
  return (
    <>
      <section className="bg-primary text-primary-fg">
        <div className="mx-auto grid max-w-content items-center gap-10 px-4 py-14 md:grid-cols-2 md:px-6 lg:px-8 lg:py-20">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] opacity-90">For growers &amp; makers</p>
            <h1 className="mt-3 text-display-lg font-medium">Sell your harvest to olive lovers everywhere.</h1>
            <p className="mt-4 text-lg opacity-90">Open your store in minutes. We handle payments, you keep 90%.</p>
            <div className="mt-8 flex flex-wrap items-center gap-6">
              <StartSellingButton />
              <a href="#how" className="inline-flex min-h-touch items-center text-sm font-medium underline underline-offset-4">
                How it works ↓
              </a>
            </div>
          </div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-primary-hover">
            <SmartImage
              src="https://images.unsplash.com/photo-1452251889946-8ff5ea7b27ab?w=1200&q=75"
              alt="Grower inspecting olives on the branch"
              fill
              priority
              sizes="(min-width: 768px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-content px-4 py-12 md:px-6 md:py-16 lg:px-8">
        <ul className="grid gap-6 md:grid-cols-3">
          {[
            [BadgePercent, 'Fair 10% commission', 'One simple fee. No listing or monthly charges.'],
            [Landmark, 'Payouts via Stripe', 'Secure transfers to your bank every 7 days.'],
            [Users, 'Built-in audience', 'Thousands of olive lovers looking for growers like you.'],
          ].map(([Icon, title, body]) => {
            const I = Icon as typeof Users;
            return (
              <li key={title as string} className="rounded-lg border border-line bg-surface p-6">
                <span className="flex size-12 items-center justify-center rounded-pill bg-primary-subtle text-primary-subtle-fg">
                  <I className="size-6" aria-hidden="true" />
                </span>
                <h2 className="mt-4 font-sans text-lg font-semibold">{title as string}</h2>
                <p className="mt-1 text-sm text-fg-muted">{body as string}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <section id="how" aria-labelledby="how-h" className="bg-canvas-subtle py-12 md:py-16">
        <div className="mx-auto max-w-content px-4 md:px-6 lg:px-8">
          <h2 id="how-h" className="text-display-sm font-medium">
            How it works
          </h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-4">
            {['Apply', 'Set up your store', 'Connect payouts', 'Get approved & start selling'].map((s, i) => (
              <li key={s} className="flex gap-4 md:flex-col">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-pill bg-primary font-semibold text-primary-fg">{i + 1}</span>
                <span className="font-medium">{s}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-content px-4 py-12 md:px-6 md:py-16 lg:px-8">
        <FeeCalculator />
      </section>

      <section aria-labelledby="t-h" className="mx-auto max-w-content px-4 pb-12 md:px-6 lg:px-8">
        <h2 id="t-h" className="text-display-sm font-medium">
          Growers on Olivia
        </h2>
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          {[
            ['“We went from farmers’ markets to shipping across the country in one season.”', 'Eleni, Kalamata Groves'],
            ['“Payouts are on time and the dashboard is simple enough to use from the grove.”', 'Marco, Frantoio Bianchi'],
            ['“Customers write to us about the harvest. That never happened on big marketplaces.”', 'Lucía, Olivar del Sur'],
          ].map(([q, who]) => (
            <figure key={who} className="rounded-lg border border-line bg-surface p-6">
              <blockquote className="font-display text-lg">{q}</blockquote>
              <figcaption className="mt-3 text-sm text-fg-muted">{who}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section id="faq" aria-labelledby="faq-h" className="mx-auto max-w-narrow px-4 pb-12 md:px-6">
        <h2 id="faq-h" className="text-display-sm font-medium">
          Questions
        </h2>
        <div className="mt-6 divide-y divide-line border-y border-line">
          {faqs.map(([q, a]) => (
            <details key={q} className="group">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between py-3 font-medium [&::-webkit-details-marker]:hidden">
                {q}
                <ChevronDown className="size-4 transition-transform duration-base group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="pb-4 text-sm text-fg-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-content px-4 pb-16 md:px-6 lg:px-8">
        <div className="flex flex-col items-center gap-4 rounded-2xl bg-primary px-6 py-12 text-center text-primary-fg">
          <h2 className="text-display-sm font-medium">Ready to open your store?</h2>
          <StartSellingButton />
        </div>
      </section>
    </>
  );
}
