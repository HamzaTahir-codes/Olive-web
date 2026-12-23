'use client';

import { Heart } from 'lucide-react';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ProductCard } from '@/components/ui/product-card';
import { ProductGridSkeleton, productGridClass } from '@/components/ui/skeleton';
import { useWishlist } from '@/lib/wishlist';

export default function WishlistPage() {
  const { data, isLoading, isError, refetch } = useWishlist();
  return (
    <div>
      <h1 className="text-display-sm font-medium">Wishlist</h1>
      <div className="mt-6">
        {isLoading ? (
          <ProductGridSkeleton count={6} />
        ) : isError ? (
          <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
            Couldn&apos;t load your wishlist.
          </Alert>
        ) : !data?.length ? (
          <EmptyState
            icon={Heart}
            title="Save what you love"
            description="Tap the heart on any product to keep it here for later."
            action={
              <Button asChild>
                <Link href="/shop">Explore products</Link>
              </Button>
            }
          />
        ) : (
          <ul className={productGridClass}>
            {data.map((e) => (
              <li key={e.product.id}>
                <ProductCard product={e.product} headingLevel="h2" />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
