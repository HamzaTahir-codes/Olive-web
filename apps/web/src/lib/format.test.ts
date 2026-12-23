import { centsToDollarsInput, discountPercent, dollarsToCents, formatPrice, formatPriceRange, formatRelative, isOnSale } from './format';

describe('formatPrice', () => {
  it('formats integer cents as USD', () => {
    expect(formatPrice(1800)).toBe('$18.00');
    expect(formatPrice(0)).toBe('$0.00');
    expect(formatPrice(123456)).toBe('$1,234.56');
    expect(formatPrice(5)).toBe('$0.05');
  });
  it('is safe for null/NaN', () => {
    expect(formatPrice(null)).toBe('$0.00');
    expect(formatPrice(undefined)).toBe('$0.00');
    expect(formatPrice(Number.NaN)).toBe('$0.00');
  });
});

describe('sale helpers', () => {
  it('computes rounded discount percent', () => {
    expect(discountPercent(1800, 2400)).toBe(25);
    expect(discountPercent(999, 1500)).toBe(33);
  });
  it('returns 0 when not on sale', () => {
    expect(discountPercent(2400, 1800)).toBe(0);
    expect(discountPercent(1800, null)).toBe(0);
    expect(isOnSale(1800, 1800)).toBe(false);
    expect(isOnSale(1800, 2000)).toBe(true);
  });
});

describe('dollarsToCents', () => {
  it('parses dollar strings to cents without float drift', () => {
    expect(dollarsToCents('12.50')).toBe(1250);
    expect(dollarsToCents('$1,299.99')).toBe(129999);
    expect(dollarsToCents('0.1')).toBe(10);
    expect(dollarsToCents('19.99')).toBe(1999);
    expect(dollarsToCents(7)).toBe(700);
  });
  it('rejects invalid input', () => {
    expect(dollarsToCents('')).toBeNull();
    expect(dollarsToCents('abc')).toBeNull();
    expect(dollarsToCents('1.234')).toBeNull();
    expect(dollarsToCents(null)).toBeNull();
  });
  it('round-trips with centsToDollarsInput', () => {
    expect(centsToDollarsInput(1250)).toBe('12.50');
    expect(dollarsToCents(centsToDollarsInput(1999))).toBe(1999);
  });
});

describe('formatPriceRange', () => {
  it('shows single price or range', () => {
    expect(formatPriceRange([1200])).toBe('$12.00');
    expect(formatPriceRange([3200, 1200, 1800])).toBe('$12.00–$32.00');
    expect(formatPriceRange([])).toBe('—');
  });
});

describe('formatRelative', () => {
  const now = new Date('2026-03-03T12:00:00Z');
  it('formats recent times', () => {
    expect(formatRelative('2026-03-03T11:59:50Z', now)).toBe('just now');
    expect(formatRelative('2026-03-03T11:55:00Z', now)).toBe('5m ago');
    expect(formatRelative('2026-03-03T10:00:00Z', now)).toBe('2h ago');
    expect(formatRelative('2026-03-01T12:00:00Z', now)).toBe('2d ago');
  });
});
