'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { Fragment, useState } from 'react';
import { PageHeader } from '@/components/dashboard/shell';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Table, TableEmpty, Td, Th, THead, Tr } from '@/components/ui/table';
import { adminApi } from '@/lib/api/endpoints';
import { formatDateTime, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';

const ENTITIES = ['Vendor', 'Product', 'Order', 'User', 'Review', 'Category', 'Coupon'];

export default function AuditLogPage() {
  const [entity, setEntity] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const params = { entity: entity || undefined, page, limit: 50 };
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'audit', params],
    queryFn: () => adminApi.auditLogs(params),
    placeholderData: keepPreviousData,
  });
  const rows = data?.data ?? [];
  return (
    <>
      <PageHeader title="Audit log" description="Every admin and system action, newest first." />
      <Select
        label="Entity"
        containerClassName="w-56"
        value={entity}
        onChange={(e) => {
          setEntity(e.target.value);
          setPage(1);
        }}
        options={[{ value: '', label: 'All entities' }, ...ENTITIES.map((e) => ({ value: e, label: e }))]}
      />
      {isLoading ? (
        <TableSkeleton rows={10} cols={5} />
      ) : isError ? (
        <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
          Couldn&apos;t load the audit log.
        </Alert>
      ) : (
        <>
          <Table caption="Audit log">
            <THead>
              <tr>
                <Th>Time</Th>
                <Th>Actor</Th>
                <Th>Action</Th>
                <Th>Entity</Th>
                <Th>
                  <span className="sr-only">Details</span>
                </Th>
              </tr>
            </THead>
            <tbody>
              {rows.length === 0 ? (
                <TableEmpty colSpan={5}>
                  <EmptyState
                    title="No activity found"
                    description="Try a different date range or filter."
                    action={<Button variant="secondary" onClick={() => setEntity('')}>Reset filters</Button>}
                  />
                </TableEmpty>
              ) : (
                rows.map((l) => (
                  <Fragment key={l.id}>
                    <Tr>
                      <Td compact className="whitespace-nowrap">
                        <time dateTime={l.createdAt} title={formatRelative(l.createdAt)}>
                          {formatDateTime(l.createdAt)}
                        </time>
                      </Td>
                      <Td compact>{l.actor?.email ?? 'System'}</Td>
                      <Td compact>
                        <Badge variant="neutral" className="font-mono">
                          {l.action}
                        </Badge>
                      </Td>
                      <Td compact>
                        {l.entity}
                        {l.entityId ? <span className="font-mono text-xs text-fg-muted"> · {l.entityId.slice(-8)}</span> : null}
                      </Td>
                      <Td compact>
                        {l.meta ? (
                          <button
                            type="button"
                            aria-expanded={open === l.id}
                            onClick={() => setOpen((o) => (o === l.id ? null : l.id))}
                            className="inline-flex h-9 items-center gap-1 rounded-md px-2 text-sm hover:bg-fg/5"
                          >
                            Details <ChevronDown className={cn('size-4 transition-transform', open === l.id && 'rotate-180')} aria-hidden="true" />
                          </button>
                        ) : null}
                      </Td>
                    </Tr>
                    {open === l.id ? (
                      <tr>
                        <td colSpan={5} className="px-4 pb-3">
                          <pre className="overflow-x-auto rounded-md bg-surface-sunken p-3 font-mono text-xs">{JSON.stringify(l.meta, null, 2)}</pre>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                ))
              )}
            </tbody>
          </Table>
          {data ? (
            <Pagination page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} limit={data.meta.limit} onPageChange={setPage} />
          ) : null}
        </>
      )}
    </>
  );
}
