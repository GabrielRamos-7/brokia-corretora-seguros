'use client';

// Resumo com IA de um registro (PRD, seções 9.18 e 11.2). O pedido responde 202 e o resumo chega
// no campo `aiSummary` do detalhe. A atualização vem pela notificação no SSE (o sino invalida o
// detalhe); enquanto está em andamento o detalhe também é consultado a cada 20 s, para o caso de
// o stream estar desconectado.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AiSummaryRequested, AiSummaryResponse } from '@brokia/shared';
import { resourceDetailKey } from '@/hooks/use-resource';
import { api } from '@/lib/api-client';
import type { ResourceName } from '@/lib/query-client';

/** Recursos com resumo com IA (o caminho do pedido é `/<recurso>/:id/ai-summary`). */
export type AiSummaryResource = Extract<
  ResourceName,
  'clients' | 'proposals' | 'policies' | 'claims' | 'crm/deals'
>;

const POLL_MS = 20_000;

export function isSummaryRunning(summary: AiSummaryResponse | null | undefined): boolean {
  return summary?.status === 'PENDING' || summary?.status === 'PROCESSING';
}

/** Observa o detalhe do registro só para o resumo (mesma chave e mesma consulta da tela). */
export function useAiSummary(resource: AiSummaryResource, id: string) {
  return useQuery({
    queryKey: resourceDetailKey(resource, id),
    queryFn: ({ signal }) =>
      api<{ aiSummary: AiSummaryResponse | null }>(`/${resource}/${id}`, { signal }),
    select: (data) => data.aiSummary,
    refetchInterval: (query) => (isSummaryRunning(query.state.data?.aiSummary) ? POLL_MS : false),
  });
}

export function useRequestAiSummary(resource: AiSummaryResource, id: string) {
  const queryClient = useQueryClient();
  const key = resourceDetailKey(resource, id);
  return useMutation({
    mutationFn: () => api<AiSummaryRequested>(`/${resource}/${id}/ai-summary`, { method: 'POST' }),
    onSuccess: () => {
      // A API já gravou PENDING: mostra o estado na hora, sem esperar a nova leitura.
      queryClient.setQueryData<{ aiSummary: AiSummaryResponse | null }>(key, (current) =>
        current
          ? {
              ...current,
              aiSummary: {
                status: 'PENDING',
                content: current.aiSummary?.content ?? null,
                error: null,
                requestedAt: new Date().toISOString(),
                generatedAt: current.aiSummary?.generatedAt ?? null,
              },
            }
          : current,
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
