'use client';

import { RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main id="main" className="flex min-h-dvh items-center justify-center">
      <EmptyState
        icon={RefreshCw}
        title="Something went wrong on our side."
        description="We've been notified. Please try again in a moment."
        action={<Button onClick={reset}>Try again</Button>}
      />
    </main>
  );
}
