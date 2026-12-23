'use client';

import { ChevronLeft, ChevronRight, ZoomIn } from 'lucide-react';
import { useRef, useState } from 'react';
import { media } from '@olivia/design-tokens';
import { Modal } from '@/components/ui/modal';
import { SmartImage } from '@/components/ui/smart-image';
import type { ProductImage } from '@/lib/api/types';
import { cn } from '@/lib/utils';

export function ProductGallery({ images, title }: { images: ProductImage[]; title: string }) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const list = images.length ? images : [{ url: '', alt: title }];
  const altOf = (img: ProductImage, i: number) => img.alt || `${title}${list.length > 1 ? ` — image ${i + 1}` : ''}`;

  const goTo = (i: number) => {
    const n = (i + list.length) % list.length;
    setIndex(n);
    const el = scroller.current;
    if (el && el.clientWidth) el.scrollTo({ left: n * el.clientWidth, behavior: 'smooth' });
  };

  return (
    <div className="flex flex-col-reverse gap-3 lg:flex-row">
      {list.length > 1 ? (
        <ul className="hidden gap-3 lg:flex lg:w-20 lg:flex-col" aria-label="Product images">
          {list.map((img, i) => (
            <li key={img.url + i}>
              <button
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Show image ${i + 1} of ${list.length}`}
                aria-current={i === index}
                className={cn(
                  'relative block aspect-square w-20 overflow-hidden rounded-md bg-surface-sunken ring-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  i === index ? 'ring-2 ring-primary' : 'opacity-80 hover:opacity-100',
                )}
              >
                <SmartImage src={img.url} alt="" fill sizes={media.sizes.productThumb} className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="relative min-w-0 flex-1">
        <div
          ref={scroller}
          className="-mx-4 flex snap-x snap-mandatory overflow-x-auto scrollbar-none md:mx-0 lg:overflow-hidden"
          onScroll={(e) => {
            const el = e.currentTarget;
            if (el.clientWidth) setIndex(Math.round(el.scrollLeft / el.clientWidth));
          }}
        >
          {list.map((img, i) => (
            <div key={img.url + i} className="relative aspect-product w-full shrink-0 snap-center overflow-hidden bg-surface-sunken md:rounded-lg">
              {img.url ? (
                <button type="button" onClick={() => setZoom(true)} className="absolute inset-0 cursor-zoom-in" aria-label={`Zoom image: ${altOf(img, i)}`}>
                  <SmartImage
                    src={img.url}
                    alt={altOf(img, i)}
                    fill
                    sizes={media.sizes.productGallery}
                    priority={i === 0}
                    fetchPriority={i === 0 ? 'high' : undefined}
                    quality={85}
                    className="object-cover"
                  />
                </button>
              ) : null}
            </div>
          ))}
        </div>
        {list.length > 1 ? (
          <>
            <span className="absolute bottom-3 right-3 rounded-pill bg-surface/90 px-2 py-0.5 text-xs font-medium tabular-nums text-fg lg:hidden" aria-hidden="true">
              {index + 1}/{list.length}
            </span>
            <div className="pointer-events-none absolute inset-y-0 hidden w-full items-center justify-between px-2 lg:flex">
              <button type="button" onClick={() => goTo(index - 1)} aria-label="Previous image" className="pointer-events-auto inline-flex size-11 items-center justify-center rounded-pill bg-surface/90 shadow-md">
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => goTo(index + 1)} aria-label="Next image" className="pointer-events-auto inline-flex size-11 items-center justify-center rounded-pill bg-surface/90 shadow-md">
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </div>
          </>
        ) : null}
        <span className="pointer-events-none absolute right-3 top-3 hidden rounded-pill bg-surface/90 p-2 lg:block" aria-hidden="true">
          <ZoomIn className="size-4" />
        </span>
      </div>
      <Modal open={zoom} onOpenChange={setZoom} title={title} size="lg">
        {zoom && list[index]?.url ? (
          <div className="relative aspect-product w-full overflow-hidden rounded-lg bg-surface-sunken">
            <SmartImage src={list[index]!.url} alt={altOf(list[index]!, index)} fill sizes="100vw" quality={90} className="object-contain" />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
