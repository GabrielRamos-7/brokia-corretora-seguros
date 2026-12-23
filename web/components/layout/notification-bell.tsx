'use client';

// Sino de notificações (PRD, seção 12.5): contador de não lidas, lista suspensa com as mais
// recentes e o stream SSE (toast em REPORT_READY e AI_SUMMARY_COMPLETED; toast de erro nas falhas;
// revalida as exportações e o detalhe cujo resumo com IA mudou).
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { NotificationResponse } from '@brokia/shared';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/icon';
import { Popover } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import {
  aiSummaryTarget,
  notificationHref,
  notificationLinkLabel,
  TOAST_TYPES,
} from '@/components/domain/notification-meta';
import {
  useMarkAllRead,
  useMarkRead,
  useNotificationsList,
  useUnreadCount,
} from '@/hooks/use-notifications';
import { useNotificationsStream } from '@/hooks/use-notifications-stream';
import { resourceDetailKey } from '@/hooks/use-resource';
import { RESOURCES } from '@/lib/query-client';
import { NotificationItem } from './notification-item';

function BellPanel({ close }: { close: () => void }) {
  const router = useRouter();
  const list = useNotificationsList({ page: 1, pageSize: 6 });
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const unread = useUnreadCount();

  const open = (notification: NotificationResponse) => {
    if (!notification.readAt) markRead.mutate(notification.id);
    const href = notificationHref(notification);
    if (href) {
      close();
      router.push(href);
    }
  };

  return (
    <div className="flex max-h-[min(36rem,80dvh)] w-[min(24rem,calc(100vw-2rem))] flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-forest-900/5 px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="font-display text-lg tracking-tight text-forest-950">Notificações</span>
          {!!unread.data?.count && (
            <span className="rounded-md bg-emerald-100/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
              {unread.data.count}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => markAll.mutate()}
          disabled={!unread.data?.count || markAll.isPending}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:text-emerald-800 disabled:opacity-50"
        >
          <Icon name="lucide:check-check" size={16} />
          Marcar todas
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {list.isPending ? (
          <div className="flex flex-col gap-3 p-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex gap-3">
                <Skeleton className="size-9 shrink-0" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-3.5 w-3/4" />
                  <Skeleton className="h-3 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : list.data && list.data.data.length > 0 ? (
          <ul className="flex flex-col">
            {list.data.data.map((n) => (
              <li key={n.id}>
                <NotificationItem notification={n} onOpen={open} compact />
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl border border-forest-900/5 bg-forest-50 text-forest-600">
              <Icon name="lucide:inbox" size={22} />
            </span>
            <p className="text-sm text-forest-700">Nada por aqui ainda.</p>
            <p className="text-xs text-forest-600">
              Avisos de renovações, relatórios e convites aparecem aqui.
            </p>
          </div>
        )}
      </div>
      <div className="border-t border-forest-900/5 p-2">
        <Link
          href="/notifications"
          onClick={close}
          className="flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold tracking-widest text-forest-950 uppercase transition-colors hover:bg-forest-50 hover:text-emerald-700"
        >
          Ver todas
          <Icon name="lucide:arrow-right" size={14} />
        </Link>
      </div>
    </div>
  );
}

export function NotificationBell({ brokerageId }: { brokerageId: string }) {
  const unread = useUnreadCount();
  const [ringing, setRinging] = useState(false);

  const queryClient = useQueryClient();

  useNotificationsStream(brokerageId, (notification) => {
    setRinging(true);
    setTimeout(() => setRinging(false), 1200);
    // Exportação terminou (pronta ou falhou): a lista "Minhas exportações" muda de status.
    if (notification.type === 'REPORT_READY' || notification.type === 'REPORT_FAILED') {
      void queryClient.invalidateQueries({ queryKey: [RESOURCES.reportExports] });
    }
    // Resumo com IA pronto ou com falha: o cartão do detalhe aberto se atualiza.
    const summaryTarget = aiSummaryTarget(notification);
    if (summaryTarget) {
      void queryClient.invalidateQueries({
        queryKey: resourceDetailKey(summaryTarget.resource, summaryTarget.id),
      });
    }
    if (notification.type === 'REPORT_FAILED' || notification.type === 'AI_SUMMARY_FAILED') {
      const href = notificationHref(notification);
      toast.error({
        title: notification.title,
        description: notification.body,
        action: href ? { label: notificationLinkLabel(notification.type), href } : undefined,
      });
    }
    if (TOAST_TYPES.has(notification.type)) {
      const href = notificationHref(notification);
      toast.success({
        title: notification.title,
        description: notification.body,
        action: href ? { label: notificationLinkLabel(notification.type), href } : undefined,
      });
    }
  });

  const count = unread.data?.count ?? 0;
  return (
    <Popover
      label="Notificações"
      role="dialog"
      trigger={({ triggerProps }) => (
        <button
          type="button"
          {...triggerProps}
          aria-label={count > 0 ? `Notificações: ${count} não lidas` : 'Notificações'}
          className="relative flex size-11 items-center justify-center rounded-full border border-forest-900/10 bg-white text-forest-700 transition-all duration-300 hover:border-forest-950 hover:bg-forest-950 hover:text-white aria-expanded:border-forest-950 aria-expanded:bg-forest-950 aria-expanded:text-white"
        >
          <Icon
            name={ringing ? 'lucide:bell-ring' : 'lucide:bell'}
            size={18}
            className={cn(ringing && 'animate-pulse')}
          />
          {count > 0 && (
            <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1 font-mono text-[10px] font-bold text-emerald-950 shadow-lg shadow-emerald-500/30 ring-2 ring-forest-50">
              {count > 99 ? '99+' : count}
            </span>
          )}
        </button>
      )}
    >
      {({ close }) => <BellPanel close={close} />}
    </Popover>
  );
}
