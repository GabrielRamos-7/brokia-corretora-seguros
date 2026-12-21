'use client';

// Consultas e mutações de notificações (PRD, seção 9.18).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NotificationResponse } from '@brokia/shared';
import { api, type Paginated } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-client';
import { toast } from '@/components/ui/toast';
import { errorMessage } from '@/lib/api-error';

export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: queryKeys.unreadCount,
    queryFn: () => api<{ count: number }>('/notifications/unread-count'),
    enabled,
  });
}

export function useNotificationsList(
  params: { unreadOnly?: boolean; page?: number; pageSize?: number },
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.notifications(params),
    queryFn: () =>
      api<Paginated<NotificationResponse>>('/notifications', {
        query: {
          unreadOnly: params.unreadOnly ? 'true' : undefined,
          page: params.page,
          pageSize: params.pageSize,
        },
      }),
    enabled,
    placeholderData: (previous) => previous,
  });
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<NotificationResponse>(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: (updated) => {
      // Atualiza as listas no lugar (sem piscar) e o contador.
      queryClient.setQueriesData<Paginated<NotificationResponse>>(
        { queryKey: queryKeys.notificationsAll },
        (page) =>
          page && {
            ...page,
            data: page.data.map((n) => (n.id === updated.id ? updated : n)),
          },
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.unreadCount });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ updated: number }>('/notifications/read-all', { method: 'POST' }),
    onSuccess: ({ updated }) => {
      queryClient.setQueryData(queryKeys.unreadCount, { count: 0 });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notificationsAll });
      toast.success(
        updated === 1
          ? '1 notificação marcada como lida.'
          : `${updated} notificações marcadas como lidas.`,
      );
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}
