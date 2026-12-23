import { ChevronLeft, Lock } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/layout/logo';

export const metadata: Metadata = { title: 'Secure checkout', robots: { index: false } };

/** CheckoutLayout: logo + "Secure checkout", no store navigation. */
export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="border-b border-line bg-canvas">
        <div className="mx-auto flex h-header max-w-content items-center justify-between gap-4 px-4 md:px-6 lg:px-8">
          <Logo />
          <p className="flex items-center gap-1.5 text-sm font-medium text-fg-muted">
            <Lock className="size-4" aria-hidden="true" /> Secure checkout
          </p>
          <Link href="/cart" className="hidden min-h-touch items-center gap-1 text-sm text-link underline-offset-4 hover:underline sm:inline-flex">
            <ChevronLeft className="size-4" aria-hidden="true" /> Back to cart
          </Link>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-content px-4 py-6 focus:outline-none md:px-6 lg:px-8 lg:py-10">
        {children}
      </main>
    </>
  );
}
