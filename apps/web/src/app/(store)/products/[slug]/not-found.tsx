import Link from 'next/link';
import { PackageX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export default function ProductNotFound() {
  return (
    <EmptyState
      icon={PackageX}
      title="This product isn't available."
      description="It may be sold out or no longer listed."
      className="py-24"
      action={
        <Button asChild>
          <Link href="/shop">See similar products</Link>
        </Button>
      }
    />
  );
}
