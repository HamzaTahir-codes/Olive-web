import type { ReactNode } from 'react';
import { Logo } from '@/components/layout/logo';
import { SmartImage } from '@/components/ui/smart-image';

/** AuthLayout: split image + form on lg, centered form below. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden bg-primary lg:block">
        <SmartImage
          src="https://images.unsplash.com/photo-1452251889946-8ff5ea7b27ab?w=1400&q=70"
          alt=""
          fill
          sizes="50vw"
          className="object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-olive-950/80 to-transparent" aria-hidden="true" />
        <p className="absolute bottom-12 left-12 right-12 font-display text-4xl font-medium text-white">“Every bottle has a grower.”</p>
      </div>
      <div className="flex flex-col px-4 py-6 sm:px-8">
        <Logo />
        <main id="main" className="mx-auto flex w-full max-w-form flex-1 flex-col justify-center py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
