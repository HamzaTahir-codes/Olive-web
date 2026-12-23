import type { ReactNode } from 'react';
import { CartDrawer } from '@/components/cart/cart-drawer';
import { Footer } from '@/components/layout/footer';
import { Navbar } from '@/components/layout/navbar';
import { getCategories } from '@/lib/api/server';

/** StoreLayout: Navbar + Footer stay mounted across storefront navigations. */
export default async function StoreLayout({ children }: { children: ReactNode }) {
  const categories = (await getCategories()) ?? [];
  return (
    <>
      <Navbar categories={categories} />
      <main id="main" tabIndex={-1} className="min-h-[60vh] focus:outline-none">
        {children}
      </main>
      <Footer categories={categories} />
      <CartDrawer />
    </>
  );
}
