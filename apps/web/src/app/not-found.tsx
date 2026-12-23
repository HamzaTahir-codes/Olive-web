import Link from 'next/link';
import { Compass } from 'lucide-react';
import { Logo } from '@/components/layout/logo';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line px-4 py-2 md:px-6">
        <Logo />
      </header>
      <main id="main" className="flex flex-1 items-center justify-center">
        <EmptyState
          icon={Compass}
          headingLevel="h2"
          title="We couldn't find that page."
          description="It may have moved or sold out."
          action={
            <Button asChild>
              <Link href="/">Go to home</Link>
            </Button>
          }
          secondary={
            <Button asChild variant="secondary">
              <Link href="/shop">Search products</Link>
            </Button>
          }
        />
      </main>
    </div>
  );
}
