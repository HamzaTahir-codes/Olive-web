import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { VendorFrame } from '@/components/dashboard/vendor-frame';

export const metadata: Metadata = { title: { default: 'Vendor dashboard', template: '%s · Vendor · Olivia Market' }, robots: { index: false } };

export default function VendorLayout({ children }: { children: ReactNode }) {
  return <VendorFrame>{children}</VendorFrame>;
}
