// TanStack Query (PRD, seção 12.1): chaves ['<recurso>', params], staleTime de 30 s.
import { QueryClient, isServer } from '@tanstack/react-query';
import { ApiError } from './api-error';

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // 4xx não melhora repetindo; rede e 5xx tentam mais uma vez.
        retry: (failureCount, error) =>
          !(error instanceof ApiError && error.status >= 400 && error.status < 500) &&
          failureCount < 1,
      },
      mutations: { retry: false },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

/** Um cliente por requisição no servidor; um único no navegador. */
export function getQueryClient(): QueryClient {
  if (isServer) return makeQueryClient();
  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
}

/** Chaves de consulta compartilhadas entre telas. */
export const queryKeys = {
  me: ['me'] as const,
  plans: ['plans'] as const,
  notifications: (params: { unreadOnly?: boolean; page?: number; pageSize?: number }) =>
    ['notifications', params] as const,
  notificationsAll: ['notifications'] as const,
  unreadCount: ['notifications-unread-count'] as const,
  invitationPublic: (id: string) => ['invitation-public', id] as const,
};
