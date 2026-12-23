'use client';

import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { palette } from '@olivia/design-tokens';
import { formatPrice, formatPriceCompact } from '@/lib/format';

export interface ChartPoint {
  date: string;
  revenueCents: number;
  orders: number;
}

/** Revenue (line, olive-600) + orders (bars, gold-500). Loaded via next/dynamic with ssr:false. */
export default function RevenueChart({ data, revenueLabel = 'Revenue' }: { data: ChartPoint[]; revenueLabel?: string }) {
  const rows = data.map((d) => ({ ...d, revenue: d.revenueCents / 100, label: d.date.slice(5) }));
  return (
    <div className="h-72 w-full" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="rgb(var(--color-line))" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'rgb(var(--color-fg-muted))' }} tickLine={false} axisLine={false} minTickGap={16} />
          <YAxis yAxisId="r" tick={{ fontSize: 12, fill: 'rgb(var(--color-fg-muted))' }} tickFormatter={(v: number) => formatPriceCompact(v * 100)} tickLine={false} axisLine={false} width={56} />
          <YAxis yAxisId="o" orientation="right" tick={{ fontSize: 12, fill: 'rgb(var(--color-fg-muted))' }} tickLine={false} axisLine={false} width={32} allowDecimals={false} />
          <Tooltip
            contentStyle={{ background: 'rgb(var(--color-fg))', color: 'rgb(var(--color-fg-inverse))', border: 0, borderRadius: 8, fontSize: 12 }}
            labelStyle={{ color: 'rgb(var(--color-fg-inverse))' }}
            formatter={(value, name) => (name === revenueLabel ? formatPrice(Number(value) * 100) : String(value))}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar yAxisId="o" dataKey="orders" name="Orders" fill={palette.gold[500]} radius={[4, 4, 0, 0]} maxBarSize={18} />
          <Line yAxisId="r" type="monotone" dataKey="revenue" name={revenueLabel} stroke={palette.olive[600]} strokeWidth={2} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

