'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useAuth } from '@/lib/auth/hooks';

/** Checkout entry: guests go straight to sign-in with ?next=/checkout (checkout needs an account). */
export function CheckoutLink({ children = 'Checkout', className }: { children?: ReactNode; className?: string }) {
  const { isAuthenticated } = useAuth();
  return (
    <Link href={isAuthenticated ? '/checkout' : '/login?next=%2Fcheckout'} className={className}>
      {children}
    </Link>
  );
}
