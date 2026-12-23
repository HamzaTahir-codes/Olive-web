'use client';

import { Clock, Search, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { SmartImage } from '@/components/ui/smart-image';
import { catalogApi } from '@/lib/api/endpoints';
import type { Suggestion } from '@/lib/api/types';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';

const RECENT_KEY = 'olivia-recent-searches';

function readRecent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}
function pushRecent(q: string) {
  try {
    const next = [q, ...readRecent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export function suggestionHref(s: Suggestion): string {
  if (s.type === 'product') return `/products/${s.slug}`;
  if (s.type === 'category') return `/categories/${s.slug}`;
  return `/store/${s.slug}`;
}

export function highlight(label: string, q: string): ReactNode {
  const i = q ? label.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return label;
  return (
    <>
      {label.slice(0, i)}
      <mark>{label.slice(i, i + q.length)}</mark>
      {label.slice(i + q.length)}
    </>
  );
}

type Option = { key: string; href: string; label: string; kind: 'recent' | Suggestion['type']; s?: Suggestion };

const GROUPS: { type: Suggestion['type']; label: string }[] = [
  { type: 'product', label: 'Products' },
  { type: 'category', label: 'Categories' },
  { type: 'vendor', label: 'Growers' },
];

/** Search combobox with debounced suggestions (DESIGN_SYSTEM §5.19). */
export function SearchSuggest({ className, defaultValue = '' }: { className?: string; defaultValue?: string }) {
  const router = useRouter();
  const id = useId();
  const listId = `${id}-list`;
  const [q, setQ] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Debounce 200ms, min 2 chars, abort in-flight requests on new keystrokes.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setItems([]);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const skel = setTimeout(() => setShowSkeleton(true), 150);
    const t = setTimeout(() => {
      catalogApi
        .suggest(term, ctrl.signal)
        .then((r) => setItems(r.slice(0, 12)))
        .catch(() => {
          if (!ctrl.signal.aborted) setItems([]);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) {
            setLoading(false);
            setShowSkeleton(false);
          }
        });
    }, 200);
    return () => {
      ctrl.abort();
      clearTimeout(t);
      clearTimeout(skel);
    };
  }, [q]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const term = q.trim();
  const options: Option[] = useMemo(() => {
    if (term.length < 2) return recent.map((r) => ({ key: `r-${r}`, href: `/search?q=${encodeURIComponent(r)}`, label: r, kind: 'recent' as const }));
    const out: Option[] = [];
    for (const g of GROUPS)
      for (const s of items.filter((x) => x.type === g.type))
        out.push({ key: `${s.type}-${s.slug}`, href: suggestionHref(s), label: s.label, kind: s.type, s });
    return out;
  }, [items, recent, term]);

  useEffect(() => setActive(-1), [options]);
  useEffect(() => {
    const o = options[active];
    if (o) router.prefetch(o.href);
  }, [active, options, router]);

  const submit = (value: string) => {
    const v = value.trim();
    if (!v) return;
    pushRecent(v);
    setOpen(false);
    inputRef.current?.blur();
    router.push(`/search?q=${encodeURIComponent(v)}`);
  };
  const go = (o: Option) => {
    if (o.kind !== 'recent') pushRecent(term);
    setOpen(false);
    router.push(o.href);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (options.length ? (a + 1) % options.length : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (options.length ? (a <= 0 ? options.length - 1 : a - 1) : -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const o = options[active];
      if (open && o) go(o);
      else submit(q);
    } else if (e.key === 'Escape') {
      if (open) setOpen(false);
      else setQ('');
    }
  };

  const showPanel = open && (term.length >= 2 || options.length > 0);
  const activeId = active >= 0 ? `${id}-opt-${active}` : undefined;

  let idx = -1;
  const renderOption = (o: Option, content: ReactNode) => {
    idx += 1;
    const i = idx;
    return (
      <li
        key={o.key}
        id={`${id}-opt-${i}`}
        role="option"
        aria-selected={active === i}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => go(o)}
        onMouseEnter={() => setActive(i)}
        className={cn('flex min-h-touch cursor-pointer items-center gap-3 rounded-md px-3 py-1.5 text-sm text-fg', active === i && 'bg-primary-subtle text-primary-subtle-fg')}
      >
        {content}
      </li>
    );
  };

  return (
    <div ref={wrapRef} className={cn('relative', className)}>
      <form
        role="search"
        action="/search"
        method="get"
        onSubmit={(e) => {
          e.preventDefault();
          submit(q);
        }}
      >
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-fg-subtle" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            name="q"
            role="combobox"
            aria-label="Search products"
            aria-expanded={showPanel}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeId}
            autoComplete="off"
            enterKeyHint="search"
            placeholder="Search olives, oils, growers…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => {
              setRecent(readRecent());
              setOpen(true);
            }}
            onKeyDown={onKeyDown}
            className="h-11 w-full rounded-pill border border-line-strong bg-surface pl-10 pr-11 text-base text-fg placeholder:text-fg-subtle focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {q ? (
            <button
              type="button"
              onClick={() => {
                setQ('');
                inputRef.current?.focus();
              }}
              className="absolute right-0 top-0 inline-flex size-11 items-center justify-center rounded-pill text-fg-muted hover:text-fg"
            >
              <X className="size-4" aria-hidden="true" />
              <span className="sr-only">Clear search</span>
            </button>
          ) : null}
        </div>
      </form>
      <div
        className={cn(
          'absolute inset-x-0 top-full z-dropdown mt-2 max-h-[70vh] overflow-y-auto rounded-lg border border-line bg-surface-raised p-1 shadow-md',
          !showPanel && 'hidden',
        )}
      >
        <ul id={listId} role="listbox" aria-label="Search suggestions">
          {term.length < 2 ? (
            options.length ? (
              <>
                <li role="presentation" className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  Recent searches
                </li>
                {options.map((o) =>
                  renderOption(
                    o,
                    <>
                      <Clock className="size-4 text-fg-subtle" aria-hidden="true" />
                      {o.label}
                    </>,
                  ),
                )}
              </>
            ) : null
          ) : loading && showSkeleton && items.length === 0 ? (
            [0, 1, 2].map((i) => (
              <li key={i} role="presentation" className="flex items-center gap-3 px-3 py-2">
                <Skeleton className="size-10" />
                <Skeleton className="h-4 flex-1" />
              </li>
            ))
          ) : !loading && options.length === 0 ? (
            <li role="presentation" className="px-3 py-4 text-sm text-fg-muted">
              No matches for “{term}”. Try ‘kalamata’ or ‘arbequina’.
            </li>
          ) : (
            GROUPS.map((g) => {
              const group = options.filter((o) => o.kind === g.type);
              if (!group.length) return null;
              return [
                <li key={`h-${g.type}`} role="presentation" className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  {g.label}
                </li>,
                ...group.map((o) =>
                  renderOption(
                    o,
                    <>
                      {g.type === 'product' ? (
                        <span className="relative size-10 shrink-0 overflow-hidden rounded-md bg-surface-sunken">
                          <SmartImage src={o.s?.imageUrl} alt="" fill sizes="40px" className="object-cover" />
                        </span>
                      ) : null}
                      <span className="min-w-0 flex-1 truncate">{highlight(o.label, term)}</span>
                      {o.s?.priceCents ? <span className="tabular-nums text-fg-muted">{formatPrice(o.s.priceCents)}</span> : null}
                    </>,
                  ),
                ),
              ];
            })
          )}
        </ul>
      </div>
    </div>
  );
}
