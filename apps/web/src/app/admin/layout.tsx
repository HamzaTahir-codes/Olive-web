import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminFrame } from '@/components/dashboard/admin-frame';

export const metadata: Metadata = { title: { default: 'Admin', template: '%s · Admin · Olivia Market' }, robots: { index: false } };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminFrame>{children}</AdminFrame>;
}
