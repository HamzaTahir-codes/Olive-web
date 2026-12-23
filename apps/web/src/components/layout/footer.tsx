import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import type { Category } from '@/lib/api/types';
import { Logo } from './logo';
import { NewsletterForm } from './newsletter-form';
import { ThemeToggle } from './theme-toggle';

function Column({ title, links }: { title: string; links: [string, string][] }) {
  const list = (
    <ul className="space-y-1">
      {links.map(([label, href]) => (
        <li key={href + label}>
          <Link href={href} className="inline-flex min-h-9 items-center text-sm text-fg-muted hover:text-fg">
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <div>
      <details className="group border-b border-line md:hidden">
        <summary className="flex h-12 cursor-pointer list-none items-center justify-between text-sm font-semibold text-fg [&::-webkit-details-marker]:hidden">
          {title}
          <ChevronDown className="size-4 transition-transform duration-base group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="pb-3">{list}</div>
      </details>
      <div className="hidden md:block">
        <h2 className="mb-3 font-sans text-sm font-semibold text-fg">{title}</h2>
        {list}
      </div>
    </div>
  );
}

export function Footer({ categories }: { categories: Category[] }) {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-line bg-canvas-subtle pb-8 pt-16">
      <div className="mx-auto grid max-w-content gap-8 px-4 md:grid-cols-2 md:px-6 lg:grid-cols-6 lg:px-8">
        <div className="lg:col-span-2">
          <Logo />
          <p className="mt-3 max-w-sm text-sm text-fg-muted">
            A marketplace for small-batch growers. Every bottle and jar has a grower’s name on it.
          </p>
          <NewsletterForm />
        </div>
        <Column
          title="Shop"
          links={[...categories.slice(0, 6).map((c) => [c.name, `/categories/${c.slug}`] as [string, string]), ['All products', '/shop']]}
        />
        <Column
          title="Growers"
          links={[
            ['Sell with us', '/sell'],
            ['Vendor login', '/login?next=/vendor'],
            ['Meet the growers', '/growers'],
          ]}
        />
        <Column
          title="Help"
          links={[
            ['Shipping', '/sell#faq'],
            ['Returns', '/account/orders'],
            ['Contact', 'mailto:support@olivia.market'],
          ]}
        />
        <Column
          title="Company"
          links={[
            ['About', '/'],
            ['Sustainability', '/'],
            ['Press', '/'],
          ]}
        />
      </div>
      <div className="mx-auto mt-12 flex max-w-content flex-col gap-4 border-t border-line px-4 pt-6 text-xs text-fg-muted md:flex-row md:items-center md:justify-between md:px-6 lg:px-8">
        <p>© {year} Olivia Market. All rights reserved.</p>
        <ul className="flex flex-wrap gap-4">
          <li>
            <Link href="/" className="hover:text-fg">
              Terms
            </Link>
          </li>
          <li>
            <Link href="/" className="hover:text-fg">
              Privacy
            </Link>
          </li>
        </ul>
        <ThemeToggle />
        <p>
          <span aria-hidden="true">🔒 </span>Payments by Stripe
        </p>
      </div>
    </footer>
  );
}
