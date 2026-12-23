import { formatPrice } from '@/lib/format';
import type { ChartPoint } from './revenue-chart';

/** Screen-reader alternative for charts (DESIGN_SYSTEM §5.22). */
export function ChartTable({ data, revenueLabel = 'Revenue' }: { data: ChartPoint[]; revenueLabel?: string }) {
  return (
    <table className="sr-only">
      <caption>{revenueLabel} and orders by day</caption>
      <thead>
        <tr>
          <th>Date</th>
          <th>{revenueLabel}</th>
          <th>Orders</th>
        </tr>
      </thead>
      <tbody>
        {data.map((d) => (
          <tr key={d.date}>
            <td>{d.date}</td>
            <td>{formatPrice(d.revenueCents)}</td>
            <td>{d.orders}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
