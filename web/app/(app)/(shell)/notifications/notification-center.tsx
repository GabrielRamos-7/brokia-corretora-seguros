'use client';

// Central de notificações (PRD, seção 9.18): todas ou só não lidas, paginadas; abrir marca como
// lida e leva ao link; "Marcar todas como lidas". Atualiza sozinha pelo stream SSE do sino.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { NotificationResponse } from '@brokia/shared';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/layout/page-header';
import { notificationHref } from '@/components/domain/notification-meta';
import { NotificationItem } from '@/components/layout/notification-item';
import {
  useMarkAllRead,
  useMarkRead,
  useNotificationsList,
  useUnreadCount,
} from '@/hooks/use-notifications';
import { errorMessage } from '@/lib/api-error';

type Filter = 'all' | 'unread';
const PAGE_SIZE = 20;

export function NotificationCenter() {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const list = useNotificationsList({ unreadOnly: filter === 'unread', page, pageSize: PAGE_SIZE });
  const unread = useUnreadCount();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const unreadCount = unread.data?.count ?? 0;

  const open = (notification: NotificationResponse) => {
    if (!notification.readAt) markRead.mutate(notification.id);
    const href = notificationHref(notification);
    if (href) router.push(href);
  };

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Central"
        title={
          <>
            Notificações <span className="text-forest-800">da corretora</span>
          </>
        }
        description="Renovações, relatórios prontos, convites aceitos e outros avisos para você."
        actions={
          <Button
            variant="dark"
            icon="lucide:check-check"
            onClick={() => markAll.mutate()}
            loading={markAll.isPending}
            disabled={unreadCount === 0}
          >
            Marcar todas como lidas
          </Button>
        }
      />

      <section className="rounded-panel border border-forest-900/5 bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-forest-900/5 px-4 py-4 md:px-6">
          <Segmented<Filter>
            label="Filtrar notificações"
            value={filter}
            onChange={(value) => {
              setFilter(value);
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'Todas' },
              { value: 'unread', label: 'Não lidas', count: unreadCount },
            ]}
          />
          {list.isFetching && !list.isPending && (
            <span className="text-xs text-forest-600" aria-live="polite">
              Atualizando…
            </span>
          )}
        </div>

        <div className="p-2 md:p-3">
          {list.isPending ? (
            <ul className="flex flex-col gap-2 p-3" aria-busy="true">
              {Array.from({ length: 5 }, (_, i) => (
                <li key={i} className="flex gap-4 p-2">
                  <Skeleton className="size-11 shrink-0 rounded-2xl" />
                  <div className="flex flex-1 flex-col gap-2.5 pt-1">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3.5 w-full" />
                  </div>
                </li>
              ))}
            </ul>
          ) : list.isError ? (
            <EmptyState
              icon="lucide:circle-alert"
              title="Não foi possível carregar"
              description={errorMessage(list.error)}
              action={
                <Button variant="secondary" icon="lucide:refresh-cw" onClick={() => list.refetch()}>
                  Tentar de novo
                </Button>
              }
            />
          ) : list.data.data.length === 0 ? (
            <EmptyState
              icon={filter === 'unread' ? 'lucide:check-check' : 'lucide:inbox'}
              title={filter === 'unread' ? 'Tudo lido por aqui' : 'Nenhuma notificação ainda'}
              description={
                filter === 'unread'
                  ? 'Você está em dia com os avisos da corretora.'
                  : 'Quando algo importante acontecer na carteira, o aviso aparece aqui e no sino.'
              }
            />
          ) : (
            <ul className="flex flex-col divide-y divide-forest-900/5">
              {list.data.data.map((n) => (
                <li key={n.id}>
                  <NotificationItem notification={n} onOpen={open} />
                </li>
              ))}
            </ul>
          )}
        </div>

        {list.data && list.data.meta.totalPages > 1 && (
          <div className="border-t border-forest-900/5 px-4 py-4 md:px-6">
            <Pagination meta={list.data.meta} onPageChange={setPage} />
          </div>
        )}
      </section>
    </div>
  );
}
