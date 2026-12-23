// TanStack Query (PRD, seção 12.1): chaves ['<recurso>', params], staleTime de 30 s.
import { MutationCache, QueryCache, QueryClient, isServer } from '@tanstack/react-query';
import { ApiError } from './api-error';

/**
 * Corretora suspensa no meio da sessão (PRD, seção 9.3): qualquer chamada recusada com
 * `403 BROKERAGE_SUSPENDED` recarrega `me`; o AppShell vê `brokerage.status === 'SUSPENDED'` e
 * troca o conteúdo pela tela "Corretora suspensa".
 */
function onApiError(client: () => QueryClient) {
  return (error: unknown) => {
    if (error instanceof ApiError && error.code === 'BROKERAGE_SUSPENDED') {
      void client().invalidateQueries({ queryKey: queryKeys.me });
    }
  };
}

function makeQueryClient() {
  const handle = onApiError(() => queryClient);
  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: handle }),
    mutationCache: new MutationCache({ onError: handle }),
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
  return queryClient;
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
  brokerage: ['brokerage-current'] as const,
};

/**
 * Recursos de cadastro (PRD, seção 12.1): listas em `['<recurso>', params]` e detalhes em
 * `['<recurso>', 'detail', id]`. Invalidar `['<recurso>']` atualiza as duas.
 */
export const RESOURCES = {
  clients: 'clients',
  coveredItems: 'covered-items',
  insurers: 'insurers',
  lines: 'lines',
  coverages: 'coverages',
  partners: 'partners',
  members: 'members',
  invitations: 'invitations',
  proposals: 'proposals',
  policies: 'policies',
  attachments: 'attachments',
  endorsements: 'endorsements',
  claims: 'claims',
  renewals: 'renewals',
  commissions: 'commissions',
  commissionSplits: 'commission-splits',
  /** Grade e detalhe de negociações (`/crm/deals`). */
  deals: 'crm/deals',
  /** Quadro Kanban (`/crm/board`): chave `['crm/board', params]`. */
  board: 'crm/board',
  /** Etapas do funil (`/crm/pipeline`). */
  pipeline: 'crm/pipeline',
  /** Atividades de uma negociação: chave `['crm/activities', dealId, params]`. */
  dealActivities: 'crm/activities',
  /** Exportações de relatórios (`/reports/exports`). */
  reportExports: 'reports/exports',
  /** Sessões do chat: lista `['chat/sessions', 'list']`, conversa `['chat/sessions', 'detail', id]`. */
  chatSessions: 'chat/sessions',
  /** Auditoria da corretora (`/audit-logs`, owner e admin). */
  auditLogs: 'audit-logs',
  /** Área do superadmin (`/admin/*`). */
  adminMetrics: 'admin/metrics',
  adminBrokerages: 'admin/brokerages',
  adminUsers: 'admin/users',
  /** Entidades: chave `['admin/entities', entidade, params]`. */
  adminEntities: 'admin/entities',
  adminAuditLogs: 'admin/audit-logs',
} as const;

/** Tudo o que muda quando uma negociação é criada, editada, movida ou excluída. */
export const CRM_RESOURCES = [
  RESOURCES.deals,
  RESOURCES.board,
  RESOURCES.pipeline,
  RESOURCES.clients,
] as const;
export type ResourceName = (typeof RESOURCES)[keyof typeof RESOURCES];
