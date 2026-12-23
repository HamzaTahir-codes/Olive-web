'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/dashboard/shell';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Table, TableEmpty, Td, Th, THead, Tr } from '@/components/ui/table';
import { adminApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import type { AdminUser, Role } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/hooks';
import { formatDate } from '@/lib/format';
import { toast } from '@/lib/toast';

const capabilities: Record<Role, string> = {
  CUSTOMER: 'shop, review and manage their own orders',
  VENDOR: 'run a store and manage its products and orders',
  ADMIN: 'manage every store, order and user on the platform',
};
const cap = (r: Role) => r.charAt(0) + r.slice(1).toLowerCase();

type Pending = { u: AdminUser; role?: Role; disabled?: boolean };

export default function AdminUsersPage() {
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<Pending | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const params = { q: debounced || undefined, page, limit: 25 };
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'users', params],
    queryFn: () => adminApi.users(params),
    placeholderData: keepPreviousData,
  });
  const m = useMutation({
    mutationFn: (p: Pending) => adminApi.updateUser(p.u.id, { role: p.role, disabled: p.disabled }),
    onSuccess: (_r, p) => {
      setPending(null);
      if (p.role) toast.success(`${p.u.name} is now ${cap(p.role)}.`);
      else toast.success(p.disabled ? `${p.u.name} disabled.` : `${p.u.name} enabled.`);
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (e) => toast.error("Couldn't update user", { body: errorMessage(e) }),
  });
  const rows = data?.data ?? [];

  let title = '';
  let description = '';
  let confirmLabel = '';
  if (pending?.role) {
    title = `Make ${pending.u.name} ${pending.role === 'ADMIN' ? 'an' : 'a'} ${cap(pending.role)}?`;
    description = `${cap(pending.role)} users can ${capabilities[pending.role]}.`;
    confirmLabel = 'Change role';
  } else if (pending) {
    title = pending.disabled ? `Disable ${pending.u.name}?` : `Enable ${pending.u.name}?`;
    description = pending.disabled ? "They'll be signed out and won't be able to sign in." : 'They will be able to sign in again.';
    confirmLabel = pending.disabled ? 'Disable user' : 'Enable user';
  }

  return (
    <>
      <PageHeader title="Users" />
      <label className="block max-w-sm">
        <span className="sr-only">Search users</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name or email…"
          className="h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-base sm:text-sm"
        />
      </label>
      {isLoading ? (
        <TableSkeleton rows={8} cols={6} />
      ) : isError ? (
        <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
          Couldn&apos;t load users.
        </Alert>
      ) : (
        <>
          <Table caption="Users">
            <THead>
              <tr>
                <Th>User</Th>
                <Th>Role</Th>
                <Th>Verified</Th>
                <Th numeric>Orders</Th>
                <Th>Joined</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </tr>
            </THead>
            <tbody>
              {rows.length === 0 ? (
                <TableEmpty colSpan={7}>
                  <EmptyState title="Nothing to show" />
                </TableEmpty>
              ) : (
                rows.map((u) => {
                  const self = u.id === me?.id;
                  return (
                    <Tr key={u.id}>
                      <Td>
                        <span className="font-medium">{u.name}</span>
                        <span className="block text-xs text-fg-muted">{u.email}</span>
                      </Td>
                      <Td>
                        <label className="sr-only" htmlFor={`role-${u.id}`}>
                          Role for {u.name}
                        </label>
                        <select
                          id={`role-${u.id}`}
                          value={u.role}
                          disabled={self}
                          title={self ? "You can't change your own role" : undefined}
                          onChange={(e) => setPending({ u, role: e.target.value as Role })}
                          className="h-9 rounded-md border border-line-strong bg-surface px-2 text-sm disabled:opacity-60"
                        >
                          {(['CUSTOMER', 'VENDOR', 'ADMIN'] as Role[]).map((r) => (
                            <option key={r} value={r}>
                              {cap(r)}
                            </option>
                          ))}
                        </select>
                      </Td>
                      <Td>{u.emailVerified ? <Badge variant="success">Verified</Badge> : <Badge variant="neutral">No</Badge>}</Td>
                      <Td numeric>{u.orderCount ?? u._count?.orders ?? 0}</Td>
                      <Td className="whitespace-nowrap">{formatDate(u.createdAt)}</Td>
                      <Td>{u.disabled ? <Badge variant="danger">Disabled</Badge> : <Badge variant="success">Active</Badge>}</Td>
                      <Td>
                        <Button
                          size="sm"
                          variant={u.disabled ? 'secondary' : 'danger-ghost'}
                          disabled={self}
                          onClick={() => setPending({ u, disabled: !u.disabled })}
                        >
                          {u.disabled ? 'Enable' : 'Disable'}
                          <span className="sr-only"> {u.name}</span>
                        </Button>
                      </Td>
                    </Tr>
                  );
                })
              )}
            </tbody>
          </Table>
          {data ? (
            <Pagination page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} limit={data.meta.limit} onPageChange={setPage} />
          ) : null}
        </>
      )}
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        tone={pending?.disabled ? 'danger' : 'primary'}
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        loading={m.isPending}
        onConfirm={() => pending && m.mutate(pending)}
      />
    </>
  );
}
