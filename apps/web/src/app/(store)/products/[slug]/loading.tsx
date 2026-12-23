import { PDPSkeleton } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <div className="mx-auto max-w-content px-4 py-6 md:px-6 lg:px-8 lg:py-8">
      <PDPSkeleton />
    </div>
  );
}
