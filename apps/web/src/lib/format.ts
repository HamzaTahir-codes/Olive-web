const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usdCompact = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const num = new Intl.NumberFormat('en-US');

/** Formats integer cents as USD, e.g. 1800 → "$18.00". Non-finite input renders "$0.00". */
export function formatPrice(cents: number | null | undefined): string {
  const c = typeof cents === 'number' && Number.isFinite(cents) ? cents : 0;
  return usd.format(Math.round(c) / 100);
}

export function formatPriceCompact(cents: number): string {
  return usdCompact.format(cents / 100);
}

export function formatNumber(n: number | null | undefined): string {
  return num.format(n ?? 0);
}

/** Percent discount between compare-at and price, rounded; 0 if not on sale. */
export function discountPercent(priceCents: number, compareAtCents?: number | null): number {
  if (!compareAtCents || compareAtCents <= priceCents || compareAtCents <= 0) return 0;
  return Math.round((1 - priceCents / compareAtCents) * 100);
}

export function isOnSale(priceCents: number, compareAtCents?: number | null): boolean {
  return !!compareAtCents && compareAtCents > priceCents;
}

/** "12.50" / "12" / "$12.5" → 1250 cents. Returns null for invalid input. */
export function dollarsToCents(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const s = String(input).replace(/[$,\s]/g, '');
  if (s === '' || !/^\d*(\.\d{0,2})?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

export function centsToDollarsInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '';
  return (cents / 100).toFixed(2);
}

/** Price range for multiple variants: "$12.00–$32.00" or single price. */
export function formatPriceRange(cents: number[]): string {
  if (cents.length === 0) return '—';
  const min = Math.min(...cents);
  const max = Math.max(...cents);
  return min === max ? formatPrice(min) : `${formatPrice(min)}–${formatPrice(max)}`;
}

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export function formatDate(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return Number.isNaN(d.getTime()) ? '—' : dateFmt.format(d);
}

export function formatDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return Number.isNaN(d.getTime()) ? '—' : dateTimeFmt.format(d);
}

/** "just now", "5m ago", "2h ago", "3d ago", otherwise a date. */
export function formatRelative(iso: string | Date | null | undefined, now: Date = new Date()): string {
  if (!iso) return '';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const diff = (now.getTime() - d.getTime()) / 1000;
  if (Number.isNaN(diff)) return '';
  if (diff < 45) return 'just now';
  if (diff < 3600) return `${Math.round(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)}h ago`;
  if (diff < 86400 * 7) return `${Math.round(diff / 86400)}d ago`;
  return formatDate(d);
}

export function pluralize(n: number, one: string, many = `${one}s`): string {
  return `${formatNumber(n)} ${n === 1 ? one : many}`;
}

export function formatWeight(grams?: number | null): string {
  if (!grams) return '—';
  return grams >= 1000 ? `${(grams / 1000).toFixed(grams % 1000 === 0 ? 0 : 1)} kg` : `${grams} g`;
}
