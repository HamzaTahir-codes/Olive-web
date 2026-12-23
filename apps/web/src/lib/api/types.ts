/**
 * API types mirroring docs/API_CONTRACT.md (+ the actual serializers in apps/api where richer).
 * Optional fields are optional because the backend may omit them in some views.
 */

export type ID = string;
export type ISODate = string;

export type Role = 'CUSTOMER' | 'VENDOR' | 'ADMIN';
export type VendorStatus = 'PENDING' | 'APPROVED' | 'SUSPENDED' | 'REJECTED';
export type ProductStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED' | 'BLOCKED';
export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'PARTIALLY_SHIPPED'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';
export type VendorOrderStatus = 'PENDING' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
export type ReviewStatus = 'VISIBLE' | 'HIDDEN';
export type CouponType = 'PERCENT' | 'FIXED';
export type PayoutStatus = 'PENDING' | 'PAID' | 'FAILED';
export type SortOption = 'relevance' | 'price_asc' | 'price_desc' | 'newest' | 'rating';

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

// ---------- Auth & users ----------
export interface UserVendorRef {
  id: ID;
  slug: string;
  name: string;
  status: VendorStatus;
}
export interface User {
  id: ID;
  email: string;
  name: string;
  role: Role;
  emailVerified: boolean;
  avatarUrl?: string | null;
  createdAt?: ISODate;
  disabled?: boolean;
  vendor?: UserVendorRef | null;
}
export interface AuthResponse {
  user: User;
  accessToken: string;
}

export interface Address {
  id: ID;
  label?: string | null;
  name?: string | null;
  line1: string;
  line2?: string | null;
  city: string;
  state?: string | null;
  postalCode: string;
  country: string;
  phone?: string | null;
  isDefault: boolean;
}
export type AddressInput = Omit<Address, 'id' | 'isDefault'> & { isDefault?: boolean };

// ---------- Catalog ----------
export interface CategoryRef {
  id: ID;
  name: string;
  slug: string;
  parentId?: ID | null;
}
export interface Category extends CategoryRef {
  imageUrl?: string | null;
  sortOrder?: number;
  productCount?: number;
  children?: Category[];
}

export interface VendorRef {
  id: ID;
  name: string;
  slug: string;
}

export interface ProductImage {
  id?: ID;
  url: string;
  alt?: string | null;
  sortOrder?: number;
}

export interface ProductCardData {
  id: ID;
  slug: string;
  title: string;
  origin?: string | null;
  tags?: string[];
  status?: ProductStatus;
  ratingAvg: number;
  ratingCount: number;
  priceCents: number;
  compareAtCents?: number | null;
  currency?: string;
  inStock: boolean;
  imageUrl?: string | null;
  images?: ProductImage[];
  variantCount?: number;
  defaultVariantId?: ID | null;
  /** Some list endpoints may include variants; used to show "From" price. */
  variants?: Pick<Variant, 'id' | 'name' | 'priceCents' | 'compareAtCents' | 'stock'>[];
  vendor: VendorRef;
  category?: CategoryRef | null;
  createdAt?: ISODate;
}

export interface Variant {
  id: ID;
  sku: string;
  name: string;
  priceCents: number;
  compareAtCents?: number | null;
  stock: number;
  weightGrams?: number;
  isActive: boolean;
}

export interface ProductVendorSummary extends VendorRef {
  logoUrl?: string | null;
  country?: string | null;
  ratingAvg?: number;
  ratingCount?: number;
  description?: string | null;
  createdAt?: ISODate;
}

export interface ProductDetail {
  id: ID;
  slug: string;
  title: string;
  description: string;
  origin?: string | null;
  tags: string[];
  status?: ProductStatus;
  ratingAvg: number;
  ratingCount: number;
  priceCents: number;
  compareAtCents?: number | null;
  inStock: boolean;
  images: ProductImage[];
  variants: Variant[];
  vendor: ProductVendorSummary;
  category?: CategoryRef | null;
  createdAt?: ISODate;
  updatedAt?: ISODate;
}

export interface Review {
  id: ID;
  rating: number;
  title?: string | null;
  body?: string | null;
  status?: ReviewStatus;
  createdAt: ISODate;
  verified?: boolean;
  verifiedPurchase?: boolean;
  user?: { id?: ID; name: string } | null;
  author?: { name: string } | null;
  product?: { id: ID; title: string; slug: string; imageUrl?: string | null } | null;
}
export interface ReviewsResponse {
  data: Review[];
  meta: PageMeta & { distribution?: Record<string, number> };
  summary?: { ratingAvg?: number; ratingCount?: number; distribution?: Record<string, number> };
}

export interface VendorPublic {
  id: ID;
  name: string;
  slug: string;
  description?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  country?: string | null;
  ratingAvg: number;
  ratingCount: number;
  productCount?: number;
  supportEmail?: string | null;
  createdAt?: ISODate;
}

export type SuggestType = 'product' | 'category' | 'vendor';
export interface Suggestion {
  type: SuggestType;
  label: string;
  slug: string;
  imageUrl?: string | null;
  priceCents?: number | null;
}

export interface ProductListParams {
  q?: string;
  category?: string;
  vendor?: string;
  /** cents */
  minPrice?: number;
  /** cents */
  maxPrice?: number;
  origin?: string;
  rating?: number;
  sort?: SortOption;
  page?: number;
  limit?: number;
}

// ---------- Cart ----------
export interface CartLine {
  id: ID;
  quantity: number;
  lineTotalCents: number;
  available?: boolean;
  variant: Pick<Variant, 'id' | 'name' | 'priceCents' | 'stock'> & Partial<Variant>;
  product: { id: ID; title: string; slug: string; imageUrl?: string | null; vendor: VendorRef };
  /** client-only: optimistic line not yet confirmed by server */
  pending?: boolean;
}
export interface Cart {
  items: CartLine[];
  subtotalCents: number;
  itemCount: number;
}

// ---------- Checkout & orders ----------
export interface CheckoutAddressInput {
  name?: string | null;
  label?: string | null;
  line1: string;
  line2?: string | null;
  city: string;
  state?: string | null;
  postalCode: string;
  country: string;
  phone?: string | null;
}
export interface CheckoutBody {
  addressId?: ID;
  address?: CheckoutAddressInput;
  couponCode?: string;
}
export interface VendorBreakdown {
  vendorId: ID;
  vendorName?: string;
  vendor?: VendorRef;
  subtotalCents: number;
  shippingCents: number;
  discountCents?: number;
  items?: { variantId?: ID; productTitle?: string; title?: string; variantName?: string; quantity: number; priceCents?: number; lineTotalCents?: number; imageUrl?: string | null }[];
}
export interface Quote {
  subtotalCents: number;
  shippingCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  couponCode?: string | null;
  vendorBreakdown: VendorBreakdown[];
}
export interface CheckoutResult {
  orderId: ID;
  orderNumber: string;
  clientSecret?: string | null;
  mockPayment?: boolean;
  totalCents?: number;
}

export interface OrderItem {
  id: ID;
  variantId?: ID | null;
  productId?: ID | null;
  productTitle: string;
  variantName: string;
  priceCents: number;
  quantity: number;
  imageUrl?: string | null;
  productSlug?: string | null;
  product?: { slug?: string; imageUrl?: string | null } | null;
}
export interface VendorOrder {
  id: ID;
  orderId?: ID;
  vendorId?: ID;
  vendor?: VendorRef & { supportEmail?: string | null };
  status: VendorOrderStatus;
  subtotalCents: number;
  shippingCents?: number;
  discountCents?: number;
  commissionCents?: number;
  payoutCents?: number;
  trackingNumber?: string | null;
  carrier?: string | null;
  shippedAt?: ISODate | null;
  deliveredAt?: ISODate | null;
  createdAt?: ISODate;
  items: OrderItem[];
  order?: {
    id: ID;
    number: string;
    createdAt: ISODate;
    status?: OrderStatus;
    shippingAddress?: CheckoutAddressInput;
    user?: { name?: string; email?: string };
  };
  customer?: { name?: string; firstName?: string; city?: string; email?: string };
  shippingAddress?: CheckoutAddressInput;
  number?: string;
}
export interface Order {
  id: ID;
  number: string;
  status: OrderStatus;
  subtotalCents: number;
  shippingCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  shippingAddress?: CheckoutAddressInput | null;
  paymentIntentId?: string | null;
  couponCode?: string | null;
  createdAt: ISODate;
  paidAt?: ISODate | null;
  cancelledAt?: ISODate | null;
  refundedAt?: ISODate | null;
  vendorOrders?: VendorOrder[];
  items?: OrderItem[];
  itemCount?: number;
  user?: { id: ID; name: string; email: string } | null;
}

export interface Notification {
  id: ID;
  type: string;
  title: string;
  body: string;
  readAt?: ISODate | null;
  createdAt: ISODate;
  link?: string | null;
}

// ---------- Vendor portal ----------
export interface VendorMe extends VendorPublic {
  status: VendorStatus;
  stripeAccountId?: string | null;
  payoutsEnabled: boolean;
  commissionPct?: number | string | null;
}
export interface StripeStatus {
  connected?: boolean;
  payoutsEnabled?: boolean;
  detailsSubmitted?: boolean;
  chargesEnabled?: boolean;
  accountId?: string | null;
  mock?: boolean;
  status?: string;
}
export interface VendorProduct {
  id: ID;
  slug: string;
  title: string;
  description?: string;
  origin?: string | null;
  tags?: string[];
  status: ProductStatus;
  categoryId?: ID;
  category?: CategoryRef | null;
  images?: ProductImage[];
  variants?: Variant[];
  ratingAvg?: number;
  ratingCount?: number;
  updatedAt?: ISODate;
  createdAt?: ISODate;
  blockedReason?: string | null;
}
export interface VendorProductInput {
  title: string;
  description: string;
  origin?: string | null;
  categoryId: ID;
  tags?: string[];
  status?: ProductStatus;
  images?: { url: string; alt?: string | null; sortOrder?: number }[];
  variants?: VariantInput[];
}
export interface VariantInput {
  id?: ID;
  sku: string;
  name: string;
  priceCents: number;
  compareAtCents?: number | null;
  stock: number;
  weightGrams?: number;
  isActive?: boolean;
}
export interface Coupon {
  id: ID;
  vendorId?: ID | null;
  code: string;
  type: CouponType;
  value: number;
  minSubtotalCents: number;
  maxUses?: number | null;
  usedCount: number;
  startsAt?: ISODate | null;
  endsAt?: ISODate | null;
  isActive: boolean;
  createdAt?: ISODate;
}
export type CouponInput = Omit<Coupon, 'id' | 'usedCount' | 'createdAt' | 'vendorId'>;
export interface Payout {
  id: ID;
  amountCents: number;
  status: PayoutStatus;
  stripeTransferId?: string | null;
  periodStart: ISODate;
  periodEnd: ISODate;
  createdAt?: ISODate;
}
export interface AnalyticsPoint {
  date: string;
  revenueCents: number;
  orders: number;
}
export interface VendorAnalytics {
  revenueCents: number;
  orders: number;
  avgOrderCents: number;
  toShip?: number;
  lowStock?: number;
  newReviews?: number;
  previous?: { revenueCents?: number; orders?: number; avgOrderCents?: number };
  topProducts: { id?: ID; productId?: ID; title: string; slug?: string; imageUrl?: string | null; units?: number; quantity?: number; revenueCents: number }[];
  series: AnalyticsPoint[];
}
export interface PresignResult {
  uploadUrl: string;
  publicUrl: string;
  headers?: Record<string, string>;
  method?: string;
}

// ---------- Admin ----------
export interface AdminStats {
  gmvCents?: number;
  orders?: number;
  commissionCents?: number;
  activeVendors?: number;
  newCustomers?: number;
  pendingVendors?: number;
  customers?: number;
  products?: number;
  series?: { date: string; gmvCents?: number; revenueCents?: number; orders: number }[];
  [k: string]: unknown;
}
export interface AdminVendor extends VendorMe {
  owner?: { id: ID; email: string; name: string; createdAt?: ISODate } | null;
  _count?: { products?: number };
  productCount?: number;
}
export interface AdminProduct extends VendorProduct {
  vendor?: VendorRef;
}
export interface AdminUser extends User {
  disabled: boolean;
  _count?: { orders?: number };
  orderCount?: number;
}
export interface AuditLog {
  id: ID;
  actorId?: ID | null;
  actor?: { id: ID; name: string; email: string } | null;
  action: string;
  entity: string;
  entityId?: ID | null;
  meta?: unknown;
  createdAt: ISODate;
}
