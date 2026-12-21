'use client';

// SSE de notificações (PRD, seções 8.19 e 12.5): GET /api/v1/notifications/stream com reconexão
// exponencial (1 s → 30 s, com variação aleatória). O stream entrega só a corretora ativa no
// momento da conexão; por isso reconecta quando ela muda.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import {
  NOTIFICATION_STREAM_EVENT,
  notificationResponseSchema,
  type NotificationResponse,
} from '@brokia/shared';
import { ApiError } from '@/lib/api-error';
import { queryKeys } from '@/lib/query-client';
import { readSse } from '@/lib/sse';

const BASE_DELAY = 1000;
const MAX_DELAY = 30_000;

export function useNotificationsStream(
  brokerageId: string | null,
  onNotification?: (notification: NotificationResponse) => void,
) {
  const queryClient = useQueryClient();
  const handlerRef = useRef(onNotification);
  useEffect(() => {
    handlerRef.current = onNotification;
  });

  useEffect(() => {
    if (!brokerageId) return;
    const controller = new AbortController();
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let connecting = false;

    const schedule = () => {
      if (stopped) return;
      const delay = Math.min(MAX_DELAY, BASE_DELAY * 2 ** attempt) * (0.75 + Math.random() * 0.5);
      attempt += 1;
      timer = setTimeout(connect, delay);
    };

    const connect = async () => {
      connecting = true;
      try {
        await readSse('/api/v1/notifications/stream', {
          signal: controller.signal,
          onOpen: () => {
            // Conectou: zera o recuo e recupera o que pode ter chegado enquanto estava fora.
            if (attempt > 0) {
              void queryClient.invalidateQueries({ queryKey: queryKeys.unreadCount });
              void queryClient.invalidateQueries({ queryKey: queryKeys.notificationsAll });
            }
            attempt = 0;
          },
          onMessage: (message) => {
            if (message.event !== NOTIFICATION_STREAM_EVENT) return;
            let parsed: NotificationResponse;
            try {
              parsed = notificationResponseSchema.parse(JSON.parse(message.data));
            } catch {
              return;
            }
            queryClient.setQueryData<{ count: number }>(queryKeys.unreadCount, (current) => ({
              count: (current?.count ?? 0) + 1,
            }));
            void queryClient.invalidateQueries({ queryKey: queryKeys.notificationsAll });
            handlerRef.current?.(parsed);
          },
        });
        connecting = false;
        schedule(); // servidor encerrou (deploy, shutdown): reconecta
      } catch (error) {
        connecting = false;
        if (controller.signal.aborted) return;
        // Sem sessão ou sem corretora: reconectar não resolve.
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          stopped = true;
          return;
        }
        schedule();
      }
    };

    const onOnline = () => {
      if (stopped || connecting || controller.signal.aborted) return;
      clearTimeout(timer);
      attempt = 0;
      timer = setTimeout(connect, 250);
    };

    void connect();
    window.addEventListener('online', onOnline);
    return () => {
      stopped = true;
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener('online', onOnline);
    };
  }, [brokerageId, queryClient]);
}
