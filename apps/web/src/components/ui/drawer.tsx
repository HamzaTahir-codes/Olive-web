'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface DrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  side?: 'right' | 'left';
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/** Side sheet: right (cart, quick view) or left (mobile nav, filters). Sticky header/footer, body scrolls. */
export function Drawer({ open, onOpenChange, title, description, side = 'right', children, footer, className }: DrawerProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-overlay bg-overlay/60 animate-fade-in" />
        <Dialog.Content
          className={cn(
            'fixed inset-y-0 z-drawer flex w-full flex-col bg-surface-raised shadow-xl focus:outline-none',
            side === 'right' ? 'right-0 sm:max-w-drawer animate-slide-in-right' : 'left-0 sm:max-w-[22rem] animate-slide-in-left',
            className,
          )}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-2 md:px-5">
            <Dialog.Title className="font-sans text-lg font-semibold text-fg">{title}</Dialog.Title>
            <Dialog.Close
              className="-mr-2 inline-flex size-11 items-center justify-center rounded-md text-fg-muted hover:bg-fg/5 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Close"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </div>
          {description ? <Dialog.Description className="sr-only">{description}</Dialog.Description> : null}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-5">{children}</div>
          {footer ? <div className="border-t border-line px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-5">{footer}</div> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
