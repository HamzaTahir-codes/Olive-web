'use client';

import { SlidersHorizontal, X } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Radio } from '@/components/ui/checkbox';
import { catalogApi } from '@/lib/api/endpoints';
import type { Category, SortOption, VendorRef } from '@/lib/api/types';
import { formatNumber } from '@/lib/format';
import { type ListingQuery, SORT_LABELS, activeFilterCount, buildHref, toApiParams } from '@/lib/listing';
import { ORIGINS } from '@/lib/status';
import { cn } from '@/lib/utils';

interface Ctx {
  query: ListingQuery;
  fixed: (keyof ListingQuery)[];
  defaults: { category?: string; vendor?: string; q?: string };
  isPending: boolean;
  navigate: (patch: Partial<ListingQuery>) => void;
  replaceAll: (next: ListingQuery) => void;
}
const ListingCtx = createContext<Ctx | null>(null);
const useListing = () => {
  const c = useContext(ListingCtx);
  if (!c) throw new Error('ListingProvider missing');
  return c;
};

/** URL is the state. Navigations run in a transition so the old grid stays visible (dimmed). */
export function ListingProvider({
  query,
  fixed = [],
  defaults = {},
  children,
}: {
  query: ListingQuery;
  fixed?: (keyof ListingQuery)[];
  defaults?: Ctx['defaults'];
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, start] = useTransition();
  const value = useMemo<Ctx>(
    () => ({
      query,
      fixed,
      defaults,
      isPending,
      navigate: (patch) => start(() => router.push(buildHref(pathname, query, { page: undefined, ...patch }), { scroll: false })),
      replaceAll: (next) => start(() => router.push(buildHref(pathname, {}, { ...next, page: undefined }), { scroll: false })),
    }),
    [query, fixed, defaults, isPending, router, pathname],
  );
  return (
    <ListingCtx.Provider value={value}>
      {isPending ? <div className="fixed inset-x-0 top-0 z-header h-0.5 animate-pulse bg-primary" role="progressbar" aria-label="Updating results" /> : null}
      {children}
    </ListingCtx.Provider>
  );
}

export function ListingResults({ children }: { children: ReactNode }) {
  const { isPending } = useListing();
  return (
    <div aria-busy={isPending || undefined} className={cn('transition-opacity duration-fast', isPending && 'opacity-60')}>
      {children}
    </div>
  );
}

function Section({ title, children, defaultOpen = true }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group border-b border-line py-2">
      <summary className="flex h-12 cursor-pointer list-none items-center justify-between text-sm font-semibold text-fg [&::-webkit-details-marker]:hidden">
        {title}
        <span className="text-fg-muted transition-transform duration-base group-open:rotate-180" aria-hidden="true">
          ▾
        </span>
      </summary>
      <div className="pb-2">{children}</div>
    </details>
  );
}

function CategoryTree({ nodes, value, onPick, depth = 0 }: { nodes: Category[]; value?: string; onPick: (slug?: string) => void; depth?: number }) {
  return (
    <ul className={cn(depth > 0 && 'ml-4 border-l border-line pl-2')}>
      {nodes.map((c) => (
        <li key={c.id}>
          <Radio name="filter-category" label={c.name} checked={value === c.slug} onChange={() => onPick(c.slug)} />
          {c.children?.length ? <CategoryTree nodes={c.children} value={value} onPick={onPick} depth={depth + 1} /> : null}
        </li>
      ))}
    </ul>
  );
}

/** Filter groups. `onChange` applies immediately (desktop) or stages (mobile drawer). */
function FilterGroups({
  state,
  onChange,
  categories,
  vendors,
  fixed,
  idPrefix,
}: {
  state: ListingQuery;
  onChange: (patch: Partial<ListingQuery>, debounce?: boolean) => void;
  categories: Category[];
  vendors: VendorRef[];
  fixed: (keyof ListingQuery)[];
  idPrefix: string;
}) {
  const [min, setMin] = useState(state.min ?? '');
  const [max, setMax] = useState(state.max ?? '');
  useEffect(() => {
    setMin(state.min ?? '');
    setMax(state.max ?? '');
  }, [state.min, state.max]);
  const priceInput =
    'h-11 w-full rounded-md border border-line-strong bg-surface pl-6 pr-2 text-base text-fg focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm tabular-nums';
  return (
    <div>
      {!fixed.includes('category') && categories.length ? (
        <Section title="Category">
          <Radio name={`${idPrefix}-cat-all`} label="All categories" checked={!state.category} onChange={() => onChange({ category: undefined })} />
          <CategoryTree nodes={categories} value={state.category} onPick={(category) => onChange({ category })} />
        </Section>
      ) : null}
      <Section title="Price">
        <div className="flex items-end gap-2">
          <label className="flex-1 text-xs text-fg-muted">
            Min price
            <span className="relative mt-1 block">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-fg-muted" aria-hidden="true">
                $
              </span>
              <input
                inputMode="decimal"
                className={priceInput}
                value={min}
                onChange={(e) => {
                  setMin(e.target.value);
                  onChange({ min: e.target.value || undefined }, true);
                }}
              />
            </span>
          </label>
          <span className="pb-3 text-fg-muted" aria-hidden="true">
            –
          </span>
          <label className="flex-1 text-xs text-fg-muted">
            Max price
            <span className="relative mt-1 block">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-fg-muted" aria-hidden="true">
                $
              </span>
              <input
                inputMode="decimal"
                className={priceInput}
                value={max}
                onChange={(e) => {
                  setMax(e.target.value);
                  onChange({ max: e.target.value || undefined }, true);
                }}
              />
            </span>
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {[
            ['Under $15', undefined, '15'],
            ['$15–$30', '15', '30'],
            ['$30+', '30', undefined],
          ].map(([label, lo, hi]) => (
            <button
              key={label}
              type="button"
              aria-pressed={state.min === lo && state.max === hi}
              onClick={() => onChange({ min: lo, max: hi })}
              className="h-9 rounded-pill border border-line px-3 text-sm text-fg hover:bg-surface-sunken aria-pressed:border-primary aria-pressed:bg-primary-subtle aria-pressed:text-primary-subtle-fg"
            >
              {label}
            </button>
          ))}
        </div>
      </Section>
      <Section title="Origin">
        <Radio name={`${idPrefix}-origin`} label="Any origin" checked={!state.origin} onChange={() => onChange({ origin: undefined })} />
        {ORIGINS.map((o) => (
          <Radio key={o} name={`${idPrefix}-origin`} label={o} checked={state.origin === o} onChange={() => onChange({ origin: o })} />
        ))}
      </Section>
      <Section title="Rating">
        {[
          ['Any rating', undefined],
          ['4★ & up', '4'],
          ['3★ & up', '3'],
        ].map(([label, v]) => (
          <Radio key={label} name={`${idPrefix}-rating`} label={label!} checked={state.rating === v} onChange={() => onChange({ rating: v })} />
        ))}
      </Section>
      {!fixed.includes('vendor') && vendors.length ? (
        <Section title="Grower" defaultOpen={!!state.vendor}>
          <Radio name={`${idPrefix}-vendor`} label="All growers" checked={!state.vendor} onChange={() => onChange({ vendor: undefined })} />
          {vendors.map((v) => (
            <Radio key={v.id} name={`${idPrefix}-vendor`} label={v.name} checked={state.vendor === v.slug} onChange={() => onChange({ vendor: v.slug })} />
          ))}
        </Section>
      ) : null}
    </div>
  );
}

/** Desktop sidebar: filters apply instantly; price debounced 500ms. */
export function FilterSidebar({ categories, vendors }: { categories: Category[]; vendors: VendorRef[] }) {
  const { query, navigate, fixed } = useListing();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  return (
    <aside aria-label="Filters" className="sticky top-[calc(theme(spacing.header)+3.5rem)] hidden max-h-[calc(100vh-8rem)] w-filter shrink-0 overflow-y-auto pr-2 lg:block">
      <h2 className="sr-only">Filters</h2>
      <FilterGroups
        idPrefix="desk"
        state={query}
        categories={categories}
        vendors={vendors}
        fixed={fixed}
        onChange={(patch, debounce) => {
          if (timer.current) clearTimeout(timer.current);
          if (debounce) timer.current = setTimeout(() => navigate(patch), 500);
          else navigate(patch);
        }}
      />
    </aside>
  );
}

/** Mobile drawer: staged, applied on "Show N products" (count prefetched with limit=1). */
function FilterDrawer({ open, onOpenChange, categories, vendors }: { open: boolean; onOpenChange: (o: boolean) => void; categories: Category[]; vendors: VendorRef[] }) {
  const { query, replaceAll, fixed, defaults } = useListing();
  const [staged, setStaged] = useState<ListingQuery>(query);
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (open) setStaged(query);
  }, [open, query]);
  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      catalogApi
        .products({ ...toApiParams(staged, defaults), page: 1, limit: 1 }, ctrl.signal)
        .then((r) => setCount(r.meta.total))
        .catch(() => setCount(null));
    }, 250);
    return () => {
      ctrl.abort();
      clearTimeout(t);
    };
  }, [staged, open, defaults]);
  const cleared: ListingQuery = { q: query.q, sort: query.sort, ...(fixed.includes('category') ? { category: query.category } : {}) };
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      side="left"
      title="Filters"
      footer={
        <div className="flex gap-3">
          <Button variant="secondary" onClick={() => setStaged(cleared)}>
            Clear all
          </Button>
          <Button
            block
            onClick={() => {
              replaceAll(staged);
              onOpenChange(false);
            }}
          >
            {count === null ? 'Show products' : `Show ${formatNumber(count)} products`}
          </Button>
        </div>
      }
    >
      <FilterGroups
        idPrefix="mob"
        state={staged}
        categories={categories}
        vendors={vendors}
        fixed={fixed}
        onChange={(patch) => setStaged((s) => ({ ...s, ...patch }))}
      />
    </Drawer>
  );
}

export function SortSelect({ allowRelevance }: { allowRelevance: boolean }) {
  const { query, navigate } = useListing();
  const value = query.sort ?? (allowRelevance ? 'relevance' : 'newest');
  const opts = (Object.keys(SORT_LABELS) as SortOption[]).filter((s) => allowRelevance || s !== 'relevance');
  return (
    <label className="flex items-center gap-2 text-sm text-fg-muted">
      <span className="hidden sm:inline">Sort</span>
      <span className="sr-only sm:hidden">Sort by</span>
      <select
        value={value}
        onChange={(e) => navigate({ sort: e.target.value as SortOption })}
        className="h-11 rounded-md border border-line-strong bg-surface px-3 text-base text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
      >
        {opts.map((s) => (
          <option key={s} value={s}>
            {SORT_LABELS[s]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ListingToolbar({
  total,
  categories,
  vendors,
  allowRelevance,
  categoryNames = {},
}: {
  total: number;
  categories: Category[];
  vendors: VendorRef[];
  allowRelevance: boolean;
  categoryNames?: Record<string, string>;
}) {
  const { query, navigate, fixed, replaceAll } = useListing();
  const [drawer, setDrawer] = useState(false);
  const n = activeFilterCount(query, fixed);
  const chips: { key: string; label: string; patch: Partial<ListingQuery> }[] = [];
  if (query.category && !fixed.includes('category'))
    chips.push({ key: 'category', label: categoryNames[query.category] ?? query.category, patch: { category: undefined } });
  if (query.origin) chips.push({ key: 'origin', label: query.origin, patch: { origin: undefined } });
  if (query.min || query.max)
    chips.push({ key: 'price', label: `${query.min ? `$${query.min}` : '$0'}–${query.max ? `$${query.max}` : 'any'}`, patch: { min: undefined, max: undefined } });
  if (query.rating) chips.push({ key: 'rating', label: `${query.rating}★ & up`, patch: { rating: undefined } });
  if (query.vendor && !fixed.includes('vendor'))
    chips.push({ key: 'vendor', label: vendors.find((v) => v.slug === query.vendor)?.name ?? query.vendor, patch: { vendor: undefined } });

  return (
    <>
      <div className="sticky top-[7.5rem] z-sticky -mx-4 flex items-center justify-between gap-3 border-b border-line bg-canvas/95 px-4 py-2 backdrop-blur lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0">
        <Button variant="secondary" className="lg:hidden" onClick={() => setDrawer(true)}>
          <SlidersHorizontal className="size-4" aria-hidden="true" /> Filters{n ? ` (${n})` : ''}
        </Button>
        <p className="hidden text-sm text-fg-muted lg:block" aria-live="polite">
          {formatNumber(total)} products
        </p>
        <SortSelect allowRelevance={allowRelevance} />
      </div>
      <p className="mt-3 text-sm text-fg-muted lg:hidden" aria-hidden="true">
        {formatNumber(total)} products
      </p>
      {chips.length ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-fg-muted">Active:</span>
          {chips.map((c) => (
            <span key={c.key} className="inline-flex h-9 items-center gap-1 rounded-pill border border-primary bg-primary-subtle pl-3 text-sm text-primary-subtle-fg">
              {c.label}
              <button
                type="button"
                onClick={() => navigate(c.patch)}
                aria-label={`Remove filter: ${c.label}`}
                className="inline-flex size-9 items-center justify-center rounded-pill hover:bg-primary/10"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={() => replaceAll({ q: query.q, sort: query.sort, ...(fixed.includes('category') ? {} : {}) })}
            className="min-h-touch px-2 text-sm font-medium text-link underline underline-offset-4"
          >
            Clear all
          </button>
        </div>
      ) : null}
      <FilterDrawer open={drawer} onOpenChange={setDrawer} categories={categories} vendors={vendors} />
    </>
  );
}

export function ClearFiltersButton({ label = 'Clear all filters' }: { label?: string }) {
  const { query, replaceAll } = useListing();
  return <Button onClick={() => replaceAll({ q: query.q })}>{label}</Button>;
}
