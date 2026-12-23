'use client';

import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { SmartImage } from '@/components/ui/smart-image';
import type { UploadKind } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import { toast } from '@/lib/toast';
import { ACCEPTED_TYPES, uploadImage, validateImageFile } from '@/lib/upload';
import { cn } from '@/lib/utils';

export interface UploadedImage {
  url: string;
  alt: string;
}

interface Pending {
  id: string;
  name: string;
  progress: number;
}

/** Multi-image uploader: presigned PUT, per-image alt text, keyboard reorder (first = cover). */
export function ImageUploader({
  value,
  onChange,
  kind = 'product',
  max = 10,
  label = 'Images',
  minEdge = 1200,
  single = false,
  aspect = 'aspect-product',
}: {
  value: UploadedImage[];
  onChange: (v: UploadedImage[]) => void;
  kind?: UploadKind;
  max?: number;
  label?: string;
  minEdge?: number;
  single?: boolean;
  aspect?: string;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const latest = useRef(value);
  latest.current = value;

  const handleFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).slice(0, single ? 1 : Math.max(0, max - value.length));
    for (const file of list) {
      try {
        validateImageFile(file);
      } catch (e) {
        toast.error('Upload failed', { body: errorMessage(e) });
        continue;
      }
      const id = `${file.name}-${Date.now()}`;
      setPending((p) => [...p, { id, name: file.name, progress: 0 }]);
      try {
        const res = await uploadImage(file, kind, (pct) => setPending((p) => p.map((x) => (x.id === id ? { ...x, progress: pct } : x))));
        if (res.width && res.height && Math.max(res.width, res.height) < minEdge)
          toast.warning('Image may look blurry', { body: `This image is small and may look blurry. Use at least ${minEdge} px.` });
        const img = { url: res.url, alt: '' };
        onChange(single ? [img] : [...latest.current, img]);
      } catch (e) {
        toast.error('Upload failed', {
          body: `${file.name} couldn't be uploaded. ${errorMessage(e, '')}`.trim(),
          action: { label: 'Retry', onClick: () => void handleFiles([file]) },
        });
      } finally {
        setPending((p) => p.filter((x) => x.id !== id));
      }
    }
  };

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={cn('rounded-lg border-2 border-dashed border-line-strong p-6 text-center transition-colors', drag && 'border-primary bg-primary-subtle/40')}
      >
        <ImagePlus className="mx-auto size-8 text-fg-muted" aria-hidden="true" />
        <p className="mt-2 text-sm text-fg">
          Drag & drop, or{' '}
          <label htmlFor={inputId} className="cursor-pointer font-medium text-link underline underline-offset-4">
            browse files
          </label>
        </p>
        <p className="mt-1 text-xs text-fg-muted">JPG, PNG or WebP under 10 MB · at least {minEdge} px</p>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={ACCEPTED_TYPES.join(',')}
          multiple={!single}
          aria-label={`Upload ${label.toLowerCase()}`}
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      {pending.length ? (
        <ul className="space-y-2" aria-live="polite">
          {pending.map((p, i) => (
            <li key={p.id} className="text-xs text-fg-muted">
              Uploading {i + 1} of {pending.length}: {p.name}
              <span className="mt-1 block h-1.5 overflow-hidden rounded-pill bg-surface-sunken">
                <span className="block h-full bg-primary transition-all" style={{ width: `${p.progress}%` }} />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {value.length ? (
        <ul className={cn('grid gap-3', single ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3')}>
          {value.map((img, i) => (
            <li key={img.url + i} className="rounded-lg border border-line bg-surface p-2">
              <div className={cn('relative overflow-hidden rounded-md bg-surface-sunken', aspect)}>
                <SmartImage src={img.url} alt={img.alt} fill sizes="200px" className="object-cover" />
                {i === 0 && !single ? <span className="absolute left-1 top-1 rounded-sm bg-surface/90 px-1.5 text-2xs font-semibold uppercase">Cover</span> : null}
              </div>
              {!single ? (
                <label className="mt-2 block text-xs text-fg-muted">
                  Alt text for image {i + 1}
                  <input
                    value={img.alt}
                    onChange={(e) => onChange(value.map((x, k) => (k === i ? { ...x, alt: e.target.value } : x)))}
                    className="mt-1 h-9 w-full rounded-md border border-line-strong bg-surface px-2 text-sm text-fg"
                  />
                </label>
              ) : null}
              <div className="mt-1 flex justify-between">
                {!single ? (
                  <span className="flex">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="inline-flex size-9 items-center justify-center rounded-md hover:bg-fg/5 disabled:opacity-40" aria-label={`Move image ${i + 1} left`}>
                      <ArrowLeft className="size-4" aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === value.length - 1} className="inline-flex size-9 items-center justify-center rounded-md hover:bg-fg/5 disabled:opacity-40" aria-label={`Move image ${i + 1} right`}>
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </button>
                  </span>
                ) : (
                  <span />
                )}
                <button type="button" onClick={() => onChange(value.filter((_, k) => k !== i))} className="inline-flex size-9 items-center justify-center rounded-md text-danger-text hover:bg-danger-subtle" aria-label={`Remove image ${i + 1}`}>
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
