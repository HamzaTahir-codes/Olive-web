import { api } from './index';
import type {
  Address,
  AddressInput,
  AdminProduct,
  AdminStats,
  AdminUser,
  AdminVendor,
  AuditLog,
  AuthResponse,
  Cart,
  Category,
  CheckoutBody,
  CheckoutResult,
  Coupon,
  CouponInput,
  Notification,
  Order,
  Paginated,
  Payout,
  PresignResult,
  ProductCardData,
  ProductDetail,
  ProductListParams,
  ProductStatus,
  Quote,
  Review,
  ReviewsResponse,
  Role,
  StripeStatus,
  Suggestion,
  User,
  VariantInput,
  Variant,
  VendorAnalytics,
  VendorMe,
  VendorOrder,
  VendorOrderStatus,
  VendorProduct,
  VendorProductInput,
  VendorPublic,
  VendorStatus,
} from './types';

type Q = Record<string, string | number | boolean | null | undefined>;

/** Accept either `T[]` or `{data: T[]}` (backend list endpoints vary). */
export function toList<T>(v: T[] | { data?: T[] } | null | undefined): T[] {
  if (!v) return [];
  if (Array.isArray(v)) return v;
  return Array.isArray(v.data) ? v.data : [];
}

/** Normalizes to Paginated<T> whether or not the endpoint paginates. */
export function toPage<T>(v: Paginated<T> | T[] | { data: T[] } | null | undefined, limit = 25): Paginated<T> {
  if (!v) return { data: [], meta: { page: 1, limit, total: 0, totalPages: 1 } };
  if (Array.isArray(v)) return { data: v, meta: { page: 1, limit: v.length, total: v.length, totalPages: 1 } };
  const meta = (v as Paginated<T>).meta ?? { page: 1, limit: v.data.length, total: v.data.length, totalPages: 1 };
  return { data: v.data ?? [], meta };
}

const enc = encodeURIComponent;

// ---------------- Auth ----------------
export const authApi = {
  login: (body: { email: string; password: string }) => api.post<AuthResponse>('/auth/login', body, { retryOn401: false }),
  register: (body: { email: string; password: string; name: string }) =>
    api.post<AuthResponse>('/auth/register', body, { retryOn401: false }),
  logout: () => api.post<{ success: boolean }>('/auth/logout', undefined, { retryOn401: false }),
  forgot: (email: string) => api.post<{ success: boolean }>('/auth/forgot-password', { email }),
  reset: (token: string, password: string) => api.post<{ success: boolean }>('/auth/reset-password', { token, password }),
  verifyEmail: (token: string) => api.post<{ success: boolean }>('/auth/verify-email', { token }),
  resendVerification: () => api.post<{ success: boolean }>('/auth/resend-verification'),
  me: () => api.get<User>('/me'),
  updateMe: (body: { name?: string; avatarUrl?: string | null }) => api.patch<User>('/me', body),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    api.post<{ success: boolean }>('/me/change-password', body),
};

// ---------------- Catalog ----------------
export const catalogApi = {
  categories: async () => toList(await api.get<Category[] | { data: Category[] }>('/categories', { auth: false })),
  products: (params: ProductListParams, signal?: AbortSignal) =>
    api.get<Paginated<ProductCardData>>('/products', { query: params as Q, auth: false, signal }),
  product: (slug: string) => api.get<ProductDetail>(`/products/${enc(slug)}`, { auth: false }),
  reviews: (slug: string, page = 1) =>
    api.get<ReviewsResponse>(`/products/${enc(slug)}/reviews`, { query: { page }, auth: false }),
  createReview: (slug: string, body: { rating: number; title: string; body: string }) =>
    api.post<Review>(`/products/${enc(slug)}/reviews`, body),
  vendors: async (params: { page?: number; limit?: number } = {}) =>
    toPage(await api.get<Paginated<VendorPublic>>('/vendors', { query: params, auth: false })),
  vendor: (slug: string) => api.get<VendorPublic>(`/vendors/${enc(slug)}`, { auth: false }),
  vendorProducts: (slug: string, params: ProductListParams = {}) =>
    api.get<Paginated<ProductCardData>>(`/vendors/${enc(slug)}/products`, { query: params as Q, auth: false }),
  suggest: async (q: string, signal?: AbortSignal) =>
    toList(await api.get<Suggestion[] | { data: Suggestion[] }>('/search/suggest', { query: { q }, auth: false, signal })),
};

// ---------------- Cart ----------------
export const cartApi = {
  get: () => api.get<Cart>('/cart'),
  add: (variantId: string, quantity: number) => api.post<Cart>('/cart/items', { variantId, quantity }),
  update: (id: string, quantity: number) => api.patch<Cart>(`/cart/items/${enc(id)}`, { quantity }),
  remove: (id: string) => api.del<Cart>(`/cart/items/${enc(id)}`),
  merge: () => api.post<Cart>('/cart/merge'),
};

// ---------------- Checkout & orders ----------------
export const checkoutApi = {
  quote: (body: CheckoutBody) => api.post<Quote>('/checkout/quote', body),
  create: (body: CheckoutBody, idempotencyKey: string) =>
    api.post<CheckoutResult>('/checkout', body, { headers: { 'Idempotency-Key': idempotencyKey } }),
  mockConfirm: (orderId: string) => api.post<Order | { success: boolean }>(`/checkout/mock-confirm/${enc(orderId)}`),
};

export const ordersApi = {
  list: async (params: { page?: number; limit?: number; status?: string } = {}) =>
    toPage(await api.get<Paginated<Order>>('/orders', { query: params })),
  get: (id: string) => api.get<Order>(`/orders/${enc(id)}`),
  cancel: (id: string) => api.post<Order>(`/orders/${enc(id)}/cancel`),
};

export const addressApi = {
  list: async () => toList(await api.get<Address[] | { data: Address[] }>('/addresses')),
  create: (body: AddressInput) => api.post<Address>('/addresses', body),
  update: (id: string, body: Partial<AddressInput>) => api.patch<Address>(`/addresses/${enc(id)}`, body),
  remove: (id: string) => api.del<void>(`/addresses/${enc(id)}`),
};

export interface WishlistEntry {
  addedAt?: string;
  product: ProductCardData;
}
export const wishlistApi = {
  list: async () => {
    const raw = toList(await api.get<(WishlistEntry | ProductCardData)[] | { data: (WishlistEntry | ProductCardData)[] }>('/wishlist'));
    return raw.map((r) => ('product' in r && r.product ? (r as WishlistEntry) : { product: r as ProductCardData }));
  },
  add: (productId: string) => api.post(`/wishlist/${enc(productId)}`),
  remove: (productId: string) => api.del(`/wishlist/${enc(productId)}`),
};

export const notificationsApi = {
  list: async (params: { page?: number; limit?: number } = {}) => {
    const r = await api.get<Paginated<Notification> & { unreadCount?: number; meta: { unreadCount?: number } }>('/notifications', { query: params });
    return { ...toPage(r), unreadCount: r?.meta?.unreadCount ?? r?.unreadCount };
  },
  read: (id: string) => api.post(`/notifications/${enc(id)}/read`),
  readAll: () => api.post<{ updated: number }>('/notifications/read-all'),
};

// ---------------- Uploads ----------------
export type UploadKind = 'product' | 'logo' | 'banner' | 'avatar';
export const uploadsApi = {
  presign: (contentType: string, kind: UploadKind) =>
    api.post<PresignResult>('/uploads/presign', { contentType, kind }),
};

// ---------------- Vendor portal ----------------
export const vendorApi = {
  apply: (body: { name: string; description: string; supportEmail: string; country: string }) =>
    api.post<{ vendor: VendorMe; accessToken?: string } | VendorMe>('/vendor/apply', body),
  me: () => api.get<VendorMe>('/vendor/me'),
  updateMe: (body: Partial<Pick<VendorMe, 'name' | 'description' | 'logoUrl' | 'bannerUrl' | 'supportEmail' | 'country'>>) =>
    api.patch<VendorMe>('/vendor/me', body),
  stripeOnboard: () => api.post<{ url: string }>('/vendor/stripe/onboard'),
  stripeStatus: () => api.get<StripeStatus>('/vendor/stripe/status'),
  products: async (params: { page?: number; limit?: number; status?: string; q?: string } = {}) =>
    toPage(await api.get<Paginated<VendorProduct>>('/vendor/products', { query: params })),
  product: (id: string) => api.get<VendorProduct>(`/vendor/products/${enc(id)}`),
  createProduct: (body: VendorProductInput) => api.post<VendorProduct>('/vendor/products', body),
  updateProduct: (id: string, body: Partial<VendorProductInput>) => api.patch<VendorProduct>(`/vendor/products/${enc(id)}`, body),
  deleteProduct: (id: string) => api.del<void>(`/vendor/products/${enc(id)}`),
  addVariant: (productId: string, body: VariantInput) => api.post<Variant>(`/vendor/products/${enc(productId)}/variants`, body),
  updateVariant: (id: string, body: Partial<VariantInput>) => api.patch<Variant>(`/vendor/variants/${enc(id)}`, body),
  deleteVariant: (id: string) => api.del<void>(`/vendor/variants/${enc(id)}`),
  updateInventory: (items: { variantId: string; stock: number }[]) => api.patch('/vendor/inventory', items),
  orders: async (params: { status?: string; page?: number; limit?: number } = {}) =>
    toPage(await api.get<Paginated<VendorOrder>>('/vendor/orders', { query: params })),
  order: (id: string) => api.get<VendorOrder>(`/vendor/orders/${enc(id)}`),
  updateOrder: (id: string, body: { status?: VendorOrderStatus; trackingNumber?: string; carrier?: string }) =>
    api.patch<VendorOrder>(`/vendor/orders/${enc(id)}`, body),
  coupons: async () => toList(await api.get<Coupon[] | { data: Coupon[] }>('/vendor/coupons')),
  createCoupon: (body: CouponInput) => api.post<Coupon>('/vendor/coupons', body),
  updateCoupon: (id: string, body: Partial<CouponInput>) => api.patch<Coupon>(`/vendor/coupons/${enc(id)}`, body),
  deleteCoupon: (id: string) => api.del<void>(`/vendor/coupons/${enc(id)}`),
  payouts: async () => {
    const r = await api.get<Paginated<Payout> & { pendingBalanceCents?: number }>('/vendor/payouts', { query: { limit: 50 } });
    return { ...toPage(r), pendingBalanceCents: r?.pendingBalanceCents };
  },
  analytics: (range: '7d' | '30d' | '90d') => api.get<VendorAnalytics>('/vendor/analytics', { query: { range } }),
  reviews: async (params: { page?: number; rating?: number } = {}) =>
    toPage(await api.get<Paginated<Review>>('/vendor/reviews', { query: params })),
};

// ---------------- Admin ----------------
export const adminApi = {
  stats: (days = 30) => api.get<AdminStats>('/admin/stats', { query: { days } }),
  vendors: async (params: { status?: VendorStatus; page?: number; limit?: number } = {}) =>
    toPage(await api.get<Paginated<AdminVendor>>('/admin/vendors', { query: params })),
  updateVendor: (id: string, body: { status?: VendorStatus; commissionPct?: number | null; reason?: string }) =>
    api.patch<AdminVendor>(`/admin/vendors/${enc(id)}`, body),
  products: async (params: { status?: ProductStatus; page?: number; limit?: number; q?: string; vendorId?: string } = {}) =>
    toPage(await api.get<Paginated<AdminProduct>>('/admin/products', { query: params })),
  updateProduct: (id: string, body: { status: ProductStatus; reason?: string }) =>
    api.patch<AdminProduct>(`/admin/products/${enc(id)}`, body),
  categories: async () => toList(await api.get<Category[] | { data: Category[] }>('/admin/categories')),
  createCategory: (body: { name: string; slug?: string; parentId?: string | null; imageUrl?: string | null; sortOrder?: number }) =>
    api.post<Category>('/admin/categories', body),
  updateCategory: (id: string, body: Partial<{ name: string; slug: string; parentId: string | null; imageUrl: string | null; sortOrder: number }>) =>
    api.patch<Category>(`/admin/categories/${enc(id)}`, body),
  deleteCategory: (id: string) => api.del<void>(`/admin/categories/${enc(id)}`),
  orders: async (params: { status?: string; page?: number; limit?: number; q?: string } = {}) =>
    toPage(await api.get<Paginated<Order>>('/admin/orders', { query: params })),
  order: (id: string) => api.get<Order>(`/admin/orders/${enc(id)}`),
  refund: (id: string, body: { reason: string; note?: string }) => api.post<Order>(`/admin/orders/${enc(id)}/refund`, body),
  users: async (params: { page?: number; limit?: number; q?: string; role?: string } = {}) =>
    toPage(await api.get<Paginated<AdminUser>>('/admin/users', { query: params })),
  updateUser: (id: string, body: { role?: Role; disabled?: boolean }) => api.patch<AdminUser>(`/admin/users/${enc(id)}`, body),
  reviews: async (params: { status?: string; page?: number; limit?: number; maxRating?: number } = {}) =>
    toPage(await api.get<Paginated<Review>>('/admin/reviews', { query: params })),
  updateReview: (id: string, body: { status: 'VISIBLE' | 'HIDDEN' }) => api.patch<Review>(`/admin/reviews/${enc(id)}`, body),
  coupons: async () => toList(await api.get<Coupon[] | { data: Coupon[] }>('/admin/coupons')),
  createCoupon: (body: CouponInput) => api.post<Coupon>('/admin/coupons', body),
  updateCoupon: (id: string, body: Partial<CouponInput>) => api.patch<Coupon>(`/admin/coupons/${enc(id)}`, body),
  deleteCoupon: (id: string) => api.del<void>(`/admin/coupons/${enc(id)}`),
  auditLogs: async (params: { page?: number; limit?: number; action?: string; entity?: string } = {}) =>
    toPage(await api.get<Paginated<AuditLog>>('/admin/audit-logs', { query: params })),
};
