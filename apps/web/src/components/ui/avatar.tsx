import { cn, initials } from '@/lib/utils';
import { SmartImage } from './smart-image';

const sizes = { 24: 'size-6 text-2xs', 32: 'size-8 text-xs', 40: 'size-10 text-sm', 64: 'size-16 text-lg', 96: 'size-24 text-2xl' };

export function Avatar({ name, src, size = 32, className }: { name?: string | null; src?: string | null; size?: keyof typeof sizes; className?: string }) {
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-pill bg-primary-subtle font-semibold text-primary-subtle-fg',
        sizes[size],
        className,
      )}
    >
      {src ? <SmartImage src={src} alt="" fill sizes={`${size}px`} className="object-cover" /> : <span aria-hidden="true">{initials(name)}</span>}
    </span>
  );
}
