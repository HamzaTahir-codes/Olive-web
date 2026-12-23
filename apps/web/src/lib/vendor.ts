'use client';

import { useQuery } from '@tanstack/react-query';
import { vendorApi } from '@/lib/api/endpoints';
import { useAuthStore } from '@/lib/auth/store';
import { qk } from '@/lib/query-client';

export function useVendorMe(enabled = true) {
  const authed = useAuthStore((s) => s.status === 'authenticated');
  return useQuery({ queryKey: qk.vendorMe, queryFn: vendorApi.me, enabled: authed && enabled, staleTime: 60_000, retry: false });
}
