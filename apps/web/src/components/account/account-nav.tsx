'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CountBadge } from '@/components/ui/badge';
import { useSessionActions, useUnreadCount } from '@/lib/auth/hooks';
import { cn } from '@/lib/utils';

const items = [
  ['Orders', '/account/orders'],
  ['Wishlist', '/account/wishlist'],
  ['Addresses', '/account/addresses'],
  ['Profile', '/account/profile'],
  ['Notifications', '/account/notifications'],
] as const;

export function AccountNav() {
  const pathname = usePathname();
  const { data: unread = 0 } = useUnreadCount();
  const { logout } = useSessionActions();
  return (
    <nav aria-label="Account">
      <ul className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 scrollbar-none lg:mx-0 lg:flex-col lg:border-0 lg:px-0">
        {items.map(([label, href]) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-11 items-center justify-between gap-3 whitespace-nowrap rounded-md px-3 text-sm font-medium',
                  active ? 'bg-primary-subtle text-primary-subtle-fg' : 'text-fg-muted hover:bg-surface-sunken hover:text-fg',
                )}
              >
                {label}
                {label === 'Notifications' && unread > 0 ? (
                  <span aria-label={`${unread} unread`}>
                    <CountBadge count={unread} />
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
        <li className="shrink-0">
          <button type="button" onClick={() => void logout()} className="flex h-11 items-center rounded-md px-3 text-sm font-medium text-fg-muted hover:bg-surface-sunken hover:text-fg">
            Sign out
          </button>
        </li>
      </ul>
    </nav>
  );
}
