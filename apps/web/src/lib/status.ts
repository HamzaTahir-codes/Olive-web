import type {
  OrderStatus,
  PayoutStatus,
  ProductStatus,
  ReviewStatus,
  VendorOrderStatus,
  VendorStatus,
} from '@/lib/api/types';

export type BadgeVariant = 'neutral' | 'primary' | 'accent' | 'sale' | 'success' | 'warning' | 'danger' | 'info';
type Entry = { variant: BadgeVariant; label: string };

// DESIGN_SYSTEM §5.5 status → badge map.
export const orderStatus: Record<OrderStatus, Entry> = {
  PENDING_PAYMENT: { variant: 'warning', label: 'Awaiting payment' },
  PAID: { variant: 'success', label: 'Paid' },
  PARTIALLY_SHIPPED: { variant: 'info', label: 'Partially shipped' },
  SHIPPED: { variant: 'info', label: 'Shipped' },
  DELIVERED: { variant: 'success', label: 'Delivered' },
  CANCELLED: { variant: 'neutral', label: 'Cancelled' },
  REFUNDED: { variant: 'neutral', label: 'Refunded' },
};
export const vendorOrderStatus: Record<VendorOrderStatus, Entry> = {
  PENDING: { variant: 'warning', label: 'New' },
  PROCESSING: { variant: 'warning', label: 'Processing' },
  SHIPPED: { variant: 'info', label: 'Shipped' },
  DELIVERED: { variant: 'success', label: 'Delivered' },
  CANCELLED: { variant: 'neutral', label: 'Cancelled' },
};
export const vendorStatus: Record<VendorStatus, Entry> = {
  PENDING: { variant: 'warning', label: 'Pending review' },
  APPROVED: { variant: 'success', label: 'Approved' },
  SUSPENDED: { variant: 'danger', label: 'Suspended' },
  REJECTED: { variant: 'danger', label: 'Rejected' },
};
export const productStatus: Record<ProductStatus, Entry> = {
  DRAFT: { variant: 'neutral', label: 'Draft' },
  ACTIVE: { variant: 'success', label: 'Active' },
  ARCHIVED: { variant: 'neutral', label: 'Archived' },
  BLOCKED: { variant: 'danger', label: 'Blocked' },
};
export const payoutStatus: Record<PayoutStatus, Entry> = {
  PENDING: { variant: 'warning', label: 'Pending' },
  PAID: { variant: 'success', label: 'Paid' },
  FAILED: { variant: 'danger', label: 'Failed' },
};
export const reviewStatus: Record<ReviewStatus, Entry> = {
  VISIBLE: { variant: 'success', label: 'Visible' },
  HIDDEN: { variant: 'neutral', label: 'Hidden' },
};

export function stockStatus(stock: number): Entry {
  if (stock <= 0) return { variant: 'danger', label: 'Sold out' };
  if (stock <= 5) return { variant: 'warning', label: `Only ${stock} left` };
  return { variant: 'success', label: 'In stock' };
}

export const COUNTRIES: { code: string; name: string }[] = [
  { code: 'US', name: 'United States' },
  { code: 'CA', name: 'Canada' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'GR', name: 'Greece' },
  { code: 'IT', name: 'Italy' },
  { code: 'ES', name: 'Spain' },
  { code: 'PT', name: 'Portugal' },
  { code: 'FR', name: 'France' },
  { code: 'DE', name: 'Germany' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'IE', name: 'Ireland' },
  { code: 'HR', name: 'Croatia' },
  { code: 'CY', name: 'Cyprus' },
  { code: 'TR', name: 'Türkiye' },
  { code: 'TN', name: 'Tunisia' },
  { code: 'MA', name: 'Morocco' },
  { code: 'IL', name: 'Israel' },
  { code: 'AU', name: 'Australia' },
];
export const countryName = (code?: string | null) => COUNTRIES.find((c) => c.code === code)?.name ?? code ?? '';

export const ORIGINS = ['Greece', 'Italy', 'Spain', 'Portugal', 'Tunisia', 'Türkiye', 'Morocco', 'Croatia', 'California'];
export const CARRIERS = ['USPS', 'UPS', 'FedEx', 'DHL', 'Other'];
