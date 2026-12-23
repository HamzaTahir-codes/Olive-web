import Link from 'next/link';
import { Store } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export default function StoreNotFound() {
  return (
    <EmptyState
      icon={Store}
      title="This store isn't available right now."
      className="py-24"
      action={
        <Button asChild>
          <Link href="/growers">Browse growers</Link>
        </Button>
      }
    />
  );
}
