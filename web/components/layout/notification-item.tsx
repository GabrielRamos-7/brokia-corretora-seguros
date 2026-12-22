'use client';

import type { NotificationResponse } from '@brokia/shared';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelative } from '@/lib/format';
import { Icon } from '@/components/ui/icon';
import {
  NOTIFICATION_META,
  NOTIFICATION_TONE_CLASSES,
  notificationLinkLabel,
} from '@/components/domain/notification-meta';

/** Linha de notificação (sino e central): ícone por tipo, título, corpo, tempo e ponto de não lida. */
export function NotificationItem({
  notification,
  onOpen,
  compact,
}: {
  notification: NotificationResponse;
  onOpen: (notification: NotificationResponse) => void;
  compact?: boolean;
}) {
  const meta = NOTIFICATION_META[notification.type];
  const unread = !notification.readAt;
  return (
    <button
      type="button"
      onClick={() => onOpen(notification)}
      className={cn(
        'group flex w-full items-start gap-4 text-left transition-colors',
        compact ? 'rounded-xl p-3 hover:bg-forest-50' : 'rounded-2xl p-4 hover:bg-forest-50 md:p-5',
      )}
    >
      <span
        className={cn(
          'flex shrink-0 items-center justify-center rounded-xl border',
          compact ? 'size-9' : 'size-11',
          NOTIFICATION_TONE_CLASSES[meta.tone],
        )}
      >
        <Icon name={meta.icon} size={compact ? 18 : 22} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-start justify-between gap-3">
          <span
            className={cn(
              'text-sm leading-snug',
              unread ? 'font-semibold text-forest-950' : 'font-medium text-forest-800',
            )}
          >
            {notification.title}
          </span>
          {unread && (
            <span
              className="mt-1.5 size-2 shrink-0 rounded-full bg-emerald-500"
              aria-label="Não lida"
            />
          )}
        </span>
        <span
          className={cn(
            'text-sm leading-relaxed text-forest-600',
            compact && 'line-clamp-2 text-xs',
          )}
        >
          {notification.body}
        </span>
        <span className="flex items-center gap-2 font-mono text-[11px] text-forest-600">
          <time dateTime={notification.createdAt} title={formatDateTime(notification.createdAt)}>
            {formatRelative(notification.createdAt)}
          </time>
          {notification.link && !compact && (
            <span className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-emerald-700 opacity-0 transition-opacity group-hover:opacity-100">
              {notificationLinkLabel(notification.type)}
              <Icon name="lucide:arrow-right" size={14} />
            </span>
          )}
        </span>
      </span>
    </button>
  );
}
