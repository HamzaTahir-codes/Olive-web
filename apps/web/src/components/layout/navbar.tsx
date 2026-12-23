'use client';

import * as DM from '@radix-ui/react-dropdown-menu';
import { ChevronDown, Heart, Menu, ShoppingBag, User as UserIcon, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CountBadge } from '@/components/ui/badge';
import { Drawer } from '@/components/ui/drawer';
import { SmartImage } from '@/components/ui/smart-image';
import type { Category } from '@/lib/api/types';
import { useAuth, useSessionActions, useUnreadCount } from '@/lib/auth/hooks';
import { useCart } from '@/lib/cart/hooks';
import { useCartUi } from '@/lib/cart/ui-store';
import { cn, firstName } from '@/lib/utils';
import { Logo } from './logo';
import { SearchSuggest } from './search-suggest';
import { ThemeToggle } from './theme-toggle';
import { useHydrated } from '@/lib/use-hydrated';

export const categoryHref = (slug: string) => `/categories/${slug}`;

const iconBtn =
  'relative inline-flex size-11 items-center justify-center rounded-md text-fg hover:bg-fg/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

function CartButton() {
  const hydrated = useHydrated();
  const { data } = useCart();
  const open = useCartUi((s) => s.openDrawer);
  const bumpKey = useCartUi((s) => s.bumpKey);
  const count = data?.itemCount ?? 0;
  return (
    <button type="button" onClick={open} disabled={!hydrated} className={iconBtn} aria-label={`Cart, ${count} ${count === 1 ? 'item' : 'items'}`}>
      <ShoppingBag className="size-6" aria-hidden="true" />
      {count > 0 ? (
        <span key={bumpKey} className="absolute -right-0.5 -top-0.5 animate-bump" aria-hidden="true">
          <CountBadge count={count} />
        </span>
      ) : null}
    </button>
  );
}

const menuItem =
  'flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-md px-3 text-sm text-fg outline-none data-[highlighted]:bg-primary-subtle data-[highlighted]:text-primary-subtle-fg';

function AccountMenu() {
  const { user, isAuthenticated } = useAuth();
  const { logout } = useSessionActions();
  const { data: unread = 0 } = useUnreadCount();
  const router = useRouter();
  const pathname = usePathname();
  const nextParam = pathname && pathname !== '/login' ? `?next=${encodeURIComponent(pathname)}` : '';
  return (
    <DM.Root modal={false}>
      <DM.Trigger className={iconBtn} aria-label={isAuthenticated ? `Account menu for ${user?.name ?? ''}` : 'Account menu'}>
        <UserIcon className="size-6" aria-hidden="true" />
        {unread > 0 ? <span className="absolute right-2 top-2 size-2 rounded-pill bg-primary" aria-hidden="true" /> : null}
      </DM.Trigger>
      <DM.Portal>
        <DM.Content align="end" sideOffset={8} className="z-dropdown w-64 rounded-lg border border-line bg-surface-raised p-1 shadow-md animate-scale-in">
          {isAuthenticated && user ? (
            <>
              <DM.Label className="px-3 py-2 text-sm">
                <span className="block font-semibold text-fg">Hi, {firstName(user.name)}</span>
                <span className="block truncate text-xs text-fg-muted">{user.email}</span>
              </DM.Label>
              <DM.Separator className="my-1 h-px bg-line" />
              {[
                ['Orders', '/account/orders'],
                ['Wishlist', '/account/wishlist'],
                ['Addresses', '/account/addresses'],
                ['Profile', '/account/profile'],
              ].map(([label, href]) => (
                <DM.Item key={href} className={menuItem} onSelect={() => router.push(href!)}>
                  {label}
                </DM.Item>
              ))}
              <DM.Item className={menuItem} onSelect={() => router.push('/account/notifications')}>
                Notifications {unread > 0 ? <CountBadge count={unread} /> : null}
              </DM.Item>
              {user.role === 'VENDOR' || user.vendor ? (
                <DM.Item className={menuItem} onSelect={() => router.push('/vendor')}>
                  Vendor dashboard
                </DM.Item>
              ) : null}
              {user.role === 'ADMIN' ? (
                <DM.Item className={menuItem} onSelect={() => router.push('/admin')}>
                  Admin
                </DM.Item>
              ) : null}
              <DM.Separator className="my-1 h-px bg-line" />
              <div className="px-2 py-1">
                <ThemeToggle />
              </div>
              <DM.Item className={menuItem} onSelect={() => void logout()}>
                Sign out
              </DM.Item>
            </>
          ) : (
            <>
              <DM.Item className={menuItem} onSelect={() => router.push(`/login${nextParam}`)}>
                Sign in
              </DM.Item>
              <DM.Item className={menuItem} onSelect={() => router.push(`/register${nextParam}`)}>
                Create account
              </DM.Item>
              <DM.Separator className="my-1 h-px bg-line" />
              <div className="px-2 py-1">
                <ThemeToggle />
              </div>
            </>
          )}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}

/** lg+ "Shop" mega-menu: click or hover-intent (150ms open / 300ms close), Esc closes & restores focus. */
function MegaMenu({ categories }: { categories: Category[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const btnRef = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const schedule = (v: boolean, ms: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(v), ms);
  };
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    categories.forEach((c) => router.prefetch(categoryHref(c.slug)));
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, categories, router]);

  const featured = categories.find((c) => /gift/i.test(c.slug)) ?? categories[0];
  return (
    <div className="hidden lg:block" onMouseEnter={() => schedule(true, 150)} onMouseLeave={() => schedule(false, 300)}>
      <button
        ref={btnRef}
        type="button"
        aria-expanded={open}
        aria-controls="mega-menu"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-11 items-center gap-1 rounded-md px-2 text-sm font-medium text-fg hover:bg-fg/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Shop <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      <div id="mega-menu" hidden={!open} className="absolute inset-x-0 top-full z-dropdown border-b border-line bg-surface-raised shadow-lg">
        <div className="mx-auto grid max-w-content grid-cols-4 gap-8 px-8 py-8">
          <div className="col-span-3 grid grid-cols-3 gap-6">
            {categories.map((c) => (
              <div key={c.id}>
                <Link href={categoryHref(c.slug)} className="text-sm font-semibold text-fg hover:underline">
                  {c.name}
                </Link>
                {c.children?.length ? (
                  <ul className="mt-2 space-y-1">
                    {c.children.map((ch) => (
                      <li key={ch.id}>
                        <Link href={categoryHref(ch.slug)} className="text-sm text-fg-muted hover:text-fg">
                          {ch.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
            <div>
              <Link href="/shop" className="text-sm font-semibold text-link underline underline-offset-4">
                Shop all products
              </Link>
            </div>
          </div>
          {featured ? (
            <Link href={categoryHref(featured.slug)} className="group block">
              <span className="relative block aspect-category overflow-hidden rounded-lg bg-surface-sunken">
                <SmartImage
                  src={featured.imageUrl ?? 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=900&q=70'}
                  alt=""
                  fill
                  sizes="300px"
                  className="object-cover transition-transform duration-slow group-hover:scale-105"
                />
              </span>
              <span className="mt-2 block text-sm font-medium text-fg">Holiday gift sets</span>
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function MobileNav({ categories, open, onOpenChange }: { categories: Category[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { isAuthenticated, user } = useAuth();
  const [expanded, setExpanded] = useState<string | null>(null);
  const linkCls = 'flex min-h-touch items-center rounded-md px-2 text-base text-fg hover:bg-fg/5';
  return (
    <Drawer open={open} onOpenChange={onOpenChange} side="left" title="Menu">
      <nav aria-label="Mobile">
        <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-[0.12em] text-fg-muted">Shop</p>
        <ul>
          {categories.map((c) => (
            <li key={c.id}>
              {c.children?.length ? (
                <>
                  <button
                    type="button"
                    aria-expanded={expanded === c.id}
                    onClick={() => setExpanded((e) => (e === c.id ? null : c.id))}
                    className={cn(linkCls, 'w-full justify-between')}
                  >
                    {c.name}
                    <ChevronDown className={cn('size-4 transition-transform', expanded === c.id && 'rotate-180')} aria-hidden="true" />
                  </button>
                  {expanded === c.id ? (
                    <ul className="ml-3 border-l border-line pl-2">
                      <li>
                        <Link href={categoryHref(c.slug)} className={linkCls}>
                          All {c.name}
                        </Link>
                      </li>
                      {c.children.map((ch) => (
                        <li key={ch.id}>
                          <Link href={categoryHref(ch.slug)} className={linkCls}>
                            {ch.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </>
              ) : (
                <Link href={categoryHref(c.slug)} className={linkCls}>
                  {c.name}
                </Link>
              )}
            </li>
          ))}
          <li>
            <Link href="/shop" className={linkCls}>
              All products
            </Link>
          </li>
        </ul>
        <hr className="my-3 border-line" />
        <ul>
          <li>
            <Link href="/growers" className={linkCls}>
              Growers
            </Link>
          </li>
          <li>
            <Link href="/sell" className={linkCls}>
              Sell with us
            </Link>
          </li>
          {isAuthenticated ? (
            <>
              <li>
                <Link href="/account/orders" className={linkCls}>
                  My orders
                </Link>
              </li>
              <li>
                <Link href="/account/wishlist" className={linkCls}>
                  Wishlist
                </Link>
              </li>
              {user?.role === 'VENDOR' ? (
                <li>
                  <Link href="/vendor" className={linkCls}>
                    Vendor dashboard
                  </Link>
                </li>
              ) : null}
              {user?.role === 'ADMIN' ? (
                <li>
                  <Link href="/admin" className={linkCls}>
                    Admin
                  </Link>
                </li>
              ) : null}
            </>
          ) : (
            <li>
              <Link href="/login" className={linkCls}>
                Sign in
              </Link>
            </li>
          )}
        </ul>
        <div className="mt-4 px-2">
          <ThemeToggle />
        </div>
      </nav>
    </Drawer>
  );
}

function PromoBar() {
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try {
      setHidden(sessionStorage.getItem('olivia-promo-dismissed') === '1');
    } catch {
      setHidden(false);
    }
  }, []);
  if (hidden) return null;
  return (
    <div className="relative bg-primary px-12 py-2 text-center text-xs font-medium text-primary-fg sm:text-sm">
      Free shipping from most growers over $60
      <button
        type="button"
        aria-label="Dismiss announcement"
        onClick={() => {
          setHidden(true);
          try {
            sessionStorage.setItem('olivia-promo-dismissed', '1');
          } catch {
            /* ignore */
          }
        }}
        className="absolute right-1 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-md hover:bg-primary-fg/10"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function Navbar({ categories }: { categories: Category[] }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setMobileOpen(false), [pathname]);
  const top = categories.slice(0, 6);
  const navLink = (active: boolean) =>
    cn(
      'inline-flex h-11 shrink-0 items-center rounded-md px-2 text-sm font-medium whitespace-nowrap hover:bg-fg/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      active ? 'text-fg underline decoration-primary decoration-2 underline-offset-8' : 'text-fg-muted hover:text-fg',
    );

  return (
    <>
      <PromoBar />
      <header className="sticky top-0 z-header border-b border-line bg-canvas/90 backdrop-blur supports-[backdrop-filter]:bg-canvas/80">
        <div className="relative mx-auto max-w-content px-4 md:px-6 lg:px-8">
          <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-1 py-1.5 lg:h-header lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-x-6 lg:py-0">
            <div className="flex items-center gap-1">
              <button type="button" className={cn(iconBtn, 'lg:hidden')} aria-label="Open menu" onClick={() => setMobileOpen(true)}>
                <Menu className="size-6" aria-hidden="true" />
              </button>
              <Logo className="hidden lg:inline-flex" />
            </div>
            <div className="flex justify-center lg:hidden">
              <Logo />
            </div>
            <SearchSuggest className="col-span-3 row-start-2 pb-1 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:mx-auto lg:w-full lg:max-w-xl lg:pb-0" />
            <div className="flex items-center justify-end gap-1 lg:col-start-3 lg:row-start-1">
              <Link href="/account/wishlist" className={cn(iconBtn, 'hidden sm:inline-flex')} aria-label="Wishlist">
                <Heart className="size-6" aria-hidden="true" />
              </Link>
              <AccountMenu />
              <CartButton />
            </div>
          </div>
          <nav aria-label="Categories" className="-mx-4 flex items-center gap-1 overflow-x-auto px-4 pb-1 scrollbar-none lg:mx-0 lg:h-11 lg:px-0 lg:pb-0">
            <MegaMenu categories={categories} />
            {top.map((c) => (
              <Link key={c.id} href={categoryHref(c.slug)} className={navLink(pathname === categoryHref(c.slug))}>
                {c.name}
              </Link>
            ))}
            <Link href="/growers" className={navLink(pathname === '/growers')}>
              Growers
            </Link>
            <span className="mx-1 hidden h-5 w-px bg-line lg:block" aria-hidden="true" />
            <Link href="/sell" className={navLink(pathname === '/sell')}>
              Sell with us
            </Link>
          </nav>
        </div>
      </header>
      <MobileNav categories={categories} open={mobileOpen} onOpenChange={setMobileOpen} />
    </>
  );
}
