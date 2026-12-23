'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Package, Star, Store, Truck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { OrderRowSkeleton } from '@/components/ui/skeleton';
import { notificationsApi } from '@/lib/api/endpoints';
import type { Notification } from '@/lib/api/types';
import { formatRelative } from '@/lib/format';
import { qk } from '@/lib/query-client';
import { cn } from '@/lib/utils';

function iconFor(type: string) {
  if (/ship|track/i.test(type)) return Truck;
  if (/order/i.test(type)) return Package;
  if (/review/i.test(type)) return Star;
  if (/vendor|store/i.test(type)) return Store;
  return Bell;
}

function group(n: Notification) {
  const d = new Date(n.createdAt);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  if (now.getTime() - d.getTime() < 7 * 86400_000) return 'This week';
  return 'Earlier';
}

export default function NotificationsPage() {
  const qc = useQueryClient();
  const router = useRouter();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: [...qk.notifications, 'list'], queryFn: () => notificationsApi.list({ limit: 50 }) });
  const setRead = (ids: string[]) => {
    const now = new Date().toISOString();
    qc.setQueryData([...qk.notifications, 'list'], (old: typeof data) =>
      old ? { ...old, data: old.data.map((n) => (ids.includes(n.id) ? { ...n, readAt: n.readAt ?? now } : n)) } : old,
    );
  };
  const read = useMutation({
    mutationFn: async (ids: string[]) => {
      // Silent retry once (PERFORMANCE_UX §4).
      if (ids.length > 1) {
        await notificationsApi.readAll().catch(() => notificationsApi.readAll());
        return;
      }
      await Promise.all(ids.map((id) => notificationsApi.read(id).catch(() => notificationsApi.read(id))));
    },
    onMutate: (ids) => setRead(ids),
    onSettled: () => qc.invalidateQueries({ queryKey: [...qk.notifications, 'unread'] }),
  });
  const list = data?.data ?? [];
  const unread = list.filter((n) => !n.readAt);
  const groups = ['Today', 'This week', 'Earlier'].map((g) => ({ g, items: list.filter((n) => group(n) === g) })).filter((x) => x.items.length);

  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-display-sm font-medium">Notifications</h1>
        {unread.length ? (
          <Button variant="secondary" size="sm" onClick={() => read.mutate(unread.map((n) => n.id))}>
            Mark all as read
          </Button>
        ) : null}
      </div>
      <div className="mt-6">
        {isLoading ? (
          <OrderRowSkeleton />
        ) : isError ? (
          <Alert variant="danger" action={<Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>}>
            Couldn&apos;t load notifications.
          </Alert>
        ) : !list.length ? (
          <EmptyState icon={Bell} title="You're all caught up" description="We'll let you know about orders, shipping and reviews." />
        ) : (
          groups.map(({ g, items }) => (
            <section key={g} className="mb-6" aria-labelledby={`g-${g}`}>
              <h2 id={`g-${g}`} className="mb-2 font-sans text-xs font-semibold uppercase tracking-wider text-fg-muted">
                {g}
              </h2>
              <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                {items.map((n) => {
                  const Icon = iconFor(n.type);
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!n.readAt) read.mutate([n.id]);
                          if (n.link) router.push(n.link);
                        }}
                        className="flex w-full gap-3 p-4 text-left hover:bg-surface-sunken/60"
                      >
                        <span className="mt-1 flex w-2 shrink-0 justify-center">
                          {!n.readAt ? (
                            <>
                              <span className="size-2 rounded-pill bg-primary" aria-hidden="true" />
                              <span className="sr-only">Unread</span>
                            </>
                          ) : null}
                        </span>
                        <Icon className="mt-0.5 size-5 shrink-0 text-fg-muted" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className={cn('block text-sm text-fg', !n.readAt && 'font-semibold')}>{n.title}</span>
                          <span className="block text-sm text-fg-muted">{n.body}</span>
                        </span>
                        <time dateTime={n.createdAt} className="shrink-0 text-xs text-fg-muted">
                          {formatRelative(n.createdAt)}
                        </time>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
