'use client';

import { CouponManager } from '@/components/dashboard/coupon-manager';
import { vendorApi } from '@/lib/api/endpoints';

const api = { list: vendorApi.coupons, create: vendorApi.createCoupon, update: vendorApi.updateCoupon, remove: vendorApi.deleteCoupon };

export default function VendorCouponsPage() {
  return <CouponManager api={api} scope="vendor" />;
}
