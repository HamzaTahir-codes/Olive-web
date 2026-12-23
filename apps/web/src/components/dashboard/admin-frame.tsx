'use client';

import { useQuery } from '@tanstack/react-query';
import { ClipboardList, FolderTree, LayoutDashboard, MessageSquare, Package, ShoppingCart, Store, Ticket, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { RequireAuth } from '@/components/auth/require-auth';
import { Spinner } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api/endpoints';
import { DashboardShell, type NavItem } from './shell';

function AdminShell({ children }: { children: ReactNode }) {
  const pending = useQuery({ queryKey: ['admin', 'vendors', 'count', 'PENDING'], queryFn: () => adminApi.vendors({ status: 'PENDING', limit: 1 }), staleTime: 60_000 });
  const items: NavItem[] = [
    { label: 'Overview', href: '/admin', icon: LayoutDashboard, exact: true },
    { label: 'Vendors', href: '/admin/vendors', icon: Store, count: pending.data?.meta.total },
    { label: 'Products', href: '/admin/products', icon: Package },
    { label: 'Categories', href: '/admin/categories', icon: FolderTree },
    { label: 'Orders', href: '/admin/orders', icon: ShoppingCart },
    { label: 'Users', href: '/admin/users', icon: Users },
    { label: 'Reviews', href: '/admin/reviews', icon: MessageSquare },
    { label: 'Coupons', href: '/admin/coupons', icon: Ticket },
    { label: 'Audit log', href: '/admin/audit-log', icon: ClipboardList },
  ];
  return (
    <DashboardShell area="Admin" items={items} footerLink={{ label: 'View storefront', href: '/' }}>
      {children}
    </DashboardShell>
  );
}

export function AdminFrame({ children }: { children: ReactNode }) {
  return (
    <RequireAuth roles={['ADMIN']} fallback={<div className="flex min-h-dvh items-center justify-center"><Spinner className="size-8 text-primary" label="Checking your session…" /></div>}>
      <AdminShell>{children}</AdminShell>
    </RequireAuth>
  );
}
