'use client';

import * as RT from '@radix-ui/react-tabs';
import type { ComponentPropsWithoutRef } from 'react';
import { cn } from '@/lib/utils';

export const Tabs = RT.Root;

export function TabsList({ className, variant = 'line', ...props }: ComponentPropsWithoutRef<typeof RT.List> & { variant?: 'line' | 'pill' }) {
  return (
    <RT.List
      className={cn(
        variant === 'line'
          ? 'flex gap-6 overflow-x-auto border-b border-line [scrollbar-width:none]'
          : 'inline-flex gap-1 rounded-pill bg-surface-sunken p-1',
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({ className, variant = 'line', ...props }: ComponentPropsWithoutRef<typeof RT.Trigger> & { variant?: 'line' | 'pill' }) {
  return (
    <RT.Trigger
      className={cn(
        'inline-flex items-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        variant === 'line'
          ? 'relative h-11 px-1 text-fg-muted hover:text-fg data-[state=active]:text-fg data-[state=active]:after:absolute data-[state=active]:after:inset-x-0 data-[state=active]:after:-bottom-px data-[state=active]:after:h-0.5 data-[state=active]:after:bg-primary'
          : 'h-9 rounded-pill px-3 text-fg-muted data-[state=active]:bg-surface data-[state=active]:text-fg data-[state=active]:shadow-sm',
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: ComponentPropsWithoutRef<typeof RT.Content>) {
  return <RT.Content className={cn('pt-6 focus-visible:outline-none', className)} {...props} />;
}
