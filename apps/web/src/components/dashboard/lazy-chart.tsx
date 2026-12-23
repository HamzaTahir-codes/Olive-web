'use client';

import dynamic from 'next/dynamic';
import { ChartSkeleton } from '@/components/ui/skeleton';

/** Recharts is heavy: only loaded on dashboards, client-side, with a matching skeleton. */
export const LazyRevenueChart = dynamic(() => import('./revenue-chart'), { ssr: false, loading: () => <ChartSkeleton /> });
