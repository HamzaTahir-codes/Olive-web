'use client';

import { CouponManager } from '@/components/dashboard/coupon-manager';
import { adminApi } from '@/lib/api/endpoints';

// The API exposes GET/POST/PATCH for platform coupons (no DELETE): disable instead.
const api = { list: adminApi.coupons, create: adminApi.createCoupon, update: adminApi.updateCoupon };

export default function AdminCouponsPage() {
  return <CouponManager api={api} scope="platform" />;
}
