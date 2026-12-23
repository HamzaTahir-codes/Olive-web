'use client';

import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Spinner } from '@/components/ui/spinner';
import type { Role } from '@/lib/api/types';
import { useRequireAuth } from '@/lib/auth/hooks';

export function Forbidden() {
  return (
    <EmptyState
      icon={ShieldAlert}
      title="You don't have access to this page."
      description="Sign in with a different account or go back."
      className="py-24"
      action={
        <Button asChild>
          <Link href="/">Go to home</Link>
        </Button>
      }
      secondary={
        <Button asChild variant="secondary">
          <Link href="/login">Sign in</Link>
        </Button>
      }
    />
  );
}

/** Client-side guard for route-group layouts: refresh first, then redirect to /login?next=. */
export function RequireAuth({ roles, children, fallback }: { roles?: Role[]; children: ReactNode; fallback?: ReactNode }) {
  const { state } = useRequireAuth(roles);
  if (state === 'checking')
    return (
      fallback ?? (
        <div className="flex min-h-[50vh] items-center justify-center">
          <Spinner className="size-8 text-primary" label="Checking your session…" />
        </div>
      )
    );
  if (state === 'forbidden') return <Forbidden />;
  return <>{children}</>;
}
