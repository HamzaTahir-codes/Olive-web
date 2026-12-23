'use client';

import * as DM from '@radix-ui/react-dropdown-menu';
import { Bell, ChevronsLeft, ChevronsRight, ExternalLink, Menu, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Badge, CountBadge } from '@/components/ui/badge';
import { Drawer } from '@/components/ui/drawer';
import { LogoMark } from '@/components/layout/logo';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { useAuth, useSessionActions, useUnreadCount } from '@/lib/auth/hooks';
import { cn } from '@/lib/utils';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  count?: number;
  /** exact match only (overview) */
  exact?: boolean;
}

const COLLAPSE_KEY = 'olivia-sidebar-collapsed';

function SideNav({ items, collapsed, onNavigate }: { items: NavItem[]; collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  return (
    <ul className="space-y-1">
      {items.map((it) => {
        const active = it.exact ? pathname === it.href : pathname === it.href || pathname.startsWith(`${it.href}/`);
        return (
          <li key={it.href}>
            <Link
              href={it.href}
              onClick={onNavigate}
              onMouseEnter={() => router.prefetch(it.href)}
              aria-current={active ? 'page' : undefined}
              title={collapsed ? it.label : undefined}
              className={cn(
                'flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active ? 'bg-primary-subtle text-primary-subtle-fg' : 'text-fg-muted hover:bg-surface-sunken hover:text-fg',
                collapsed && 'justify-center px-0',
              )}
            >
              <it.icon className="size-5 shrink-0" aria-hidden="true" />
              {collapsed ? <span className="sr-only">{it.label}</span> : <span className="flex-1">{it.label}</span>}
              {it.count && !collapsed ? (
                <span aria-hidden="true">
                  <CountBadge count={it.count} />
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function DashboardShell({
  area,
  items,
  banner,
  children,
  footerLink,
}: {
  area: 'Vendor' | 'Admin';
  items: NavItem[];
  banner?: ReactNode;
  children: ReactNode;
  footerLink?: { label: string; href: string };
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const pathname = usePathname();
  const { user } = useAuth();
  const { logout } = useSessionActions();
  const { data: unread = 0 } = useUnreadCount();
  const router = useRouter();

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1');
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => setMobile(false), [pathname]);
  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      } catch {
        /* ignore */
      }
      return !c;
    });
  };
  const current = [...items].sort((a, b) => b.href.length - a.href.length).find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));

  const brand = (
    <Link href={area === 'Admin' ? '/admin' : '/vendor'} className="flex min-h-touch items-center gap-2">
      <LogoMark />
      {!collapsed ? (
        <span className="flex items-center gap-2 text-sm font-semibold text-fg">
          Olivia {area === 'Admin' ? <Badge variant="accent">Admin</Badge> : <span className="text-fg-muted">Vendor</span>}
        </span>
      ) : null}
    </Link>
  );

  return (
    <div className="flex min-h-dvh bg-canvas">
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface p-3 lg:flex',
          collapsed ? 'w-sidebar-collapsed' : 'w-sidebar',
        )}
      >
        <div className="mb-4 px-1">{brand}</div>
        <nav aria-label={`${area} navigation`} className="flex-1 overflow-y-auto">
          <SideNav items={items} collapsed={collapsed} />
        </nav>
        <div className="space-y-1 border-t border-line pt-3">
          {footerLink ? (
            <Link href={footerLink.href} className={cn('flex h-10 items-center gap-3 rounded-md px-3 text-sm text-fg-muted hover:bg-surface-sunken hover:text-fg', collapsed && 'justify-center px-0')}>
              <ExternalLink className="size-5" aria-hidden="true" />
              {collapsed ? <span className="sr-only">{footerLink.label}</span> : footerLink.label}
            </Link>
          ) : null}
          <button
            type="button"
            onClick={toggle}
            aria-expanded={!collapsed}
            className={cn('flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm text-fg-muted hover:bg-surface-sunken hover:text-fg', collapsed && 'justify-center px-0')}
          >
            {collapsed ? <ChevronsRight className="size-5" aria-hidden="true" /> : <ChevronsLeft className="size-5" aria-hidden="true" />}
            {collapsed ? <span className="sr-only">Expand sidebar</span> : 'Collapse'}
          </button>
        </div>
      </aside>

      <Drawer open={mobile} onOpenChange={setMobile} side="left" title={`${area} menu`}>
        <nav aria-label={`${area} navigation (mobile)`}>
          <SideNav items={items} collapsed={false} onNavigate={() => setMobile(false)} />
          {footerLink ? (
            <Link href={footerLink.href} className="mt-4 flex h-10 items-center gap-3 rounded-md px-3 text-sm text-fg-muted">
              <ExternalLink className="size-5" aria-hidden="true" /> {footerLink.label}
            </Link>
          ) : null}
        </nav>
      </Drawer>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-sticky flex h-16 items-center gap-2 border-b border-line bg-canvas/90 px-4 backdrop-blur md:px-6">
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-md hover:bg-fg/5 lg:hidden"
            aria-label="Open menu"
            onClick={() => setMobile(true)}
          >
            <Menu className="size-6" aria-hidden="true" />
          </button>
          <p className="min-w-0 flex-1 truncate text-sm text-fg-muted">
            <span className="hidden sm:inline">{area} / </span>
            <span className="font-medium text-fg">{current?.label ?? 'Overview'}</span>
          </p>
          <Link href="/account/notifications" className="relative inline-flex size-11 items-center justify-center rounded-md hover:bg-fg/5" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
            <Bell className="size-5" aria-hidden="true" />
            {unread ? (
              <span className="absolute right-1 top-1" aria-hidden="true">
                <CountBadge count={unread} />
              </span>
            ) : null}
          </Link>
          <DM.Root modal={false}>
            <DM.Trigger className="inline-flex size-11 items-center justify-center rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Account menu">
              <Avatar name={user?.name} src={user?.avatarUrl} size={32} />
            </DM.Trigger>
            <DM.Portal>
              <DM.Content align="end" sideOffset={8} className="z-dropdown w-60 rounded-lg border border-line bg-surface-raised p-1 shadow-md">
                <DM.Label className="px-3 py-2 text-sm">
                  <span className="block font-semibold">{user?.name}</span>
                  <span className="block truncate text-xs text-fg-muted">{user?.email}</span>
                </DM.Label>
                <DM.Separator className="my-1 h-px bg-line" />
                {[
                  ['Storefront', '/'],
                  ['My account', '/account/profile'],
                  ...(user?.role === 'ADMIN' && area !== 'Admin' ? [['Admin', '/admin']] : []),
                  ...(user?.vendor && area !== 'Vendor' ? [['Vendor dashboard', '/vendor']] : []),
                ].map(([l, h]) => (
                  <DM.Item key={h} onSelect={() => router.push(h!)} className="flex h-10 cursor-pointer items-center rounded-md px-3 text-sm outline-none data-[highlighted]:bg-primary-subtle">
                    {l}
                  </DM.Item>
                ))}
                <div className="px-2 py-1">
                  <ThemeToggle />
                </div>
                <DM.Item onSelect={() => void logout()} className="flex h-10 cursor-pointer items-center rounded-md px-3 text-sm outline-none data-[highlighted]:bg-primary-subtle">
                  Sign out
                </DM.Item>
              </DM.Content>
            </DM.Portal>
          </DM.Root>
        </header>
        {banner}
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-wide flex-1 space-y-6 p-4 focus:outline-none md:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-3xl font-medium text-fg">{title}</h1>
        {description ? <p className="mt-1 text-sm text-fg-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Link-based status tabs (deep-linkable `?status=`), rendered as role=tab for the e2e/a11y contract. */
export function StatusTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-6 overflow-x-auto border-b border-line scrollbar-none">
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            onKeyDown={(e) => {
              const i = tabs.findIndex((x) => x.value === value);
              if (e.key === 'ArrowRight') onChange(tabs[(i + 1) % tabs.length]!.value);
              if (e.key === 'ArrowLeft') onChange(tabs[(i - 1 + tabs.length) % tabs.length]!.value);
            }}
            tabIndex={active ? 0 : -1}
            className={cn(
              'relative inline-flex h-11 shrink-0 items-center gap-2 px-1 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active ? 'text-fg after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-primary' : 'text-fg-muted hover:text-fg',
            )}
          >
            {t.label}
            {t.count !== undefined ? <Badge variant="neutral">{t.count}</Badge> : null}
          </button>
        );
      })}
    </div>
  );
}
