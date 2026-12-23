'use client';

import { RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

/** Storefront segment boundary: header/footer stay mounted. */
export default function StoreError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <EmptyState
      icon={RefreshCw}
      className="py-24"
      title="Something went wrong on our side."
      description="We've been notified. Please try again in a moment."
      action={<Button onClick={reset}>Try again</Button>}
    />
  );
}
