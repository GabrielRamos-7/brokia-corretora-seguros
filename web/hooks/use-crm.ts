'use client';

// Consultas e mutações do CRM (PRD, seções 9.14 e 12.5). O mover é otimista: o card muda de lugar
// no cache do quadro na hora (`onMutate`), volta ao lugar se a API recusar (`onError`) e o quadro
// é revalidado no fim (`onSettled`), quando não há outro mover em andamento.
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import type { BoardResponse, DealCard, PipelineResponse, StageKind } from '@brokia/shared';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { RESOURCES } from '@/lib/query-client';

export type BoardParams = Record<string, string | number>;

export const pipelineKey = [RESOURCES.pipeline] as const;
export const boardKey = (params: BoardParams) => [RESOURCES.board, params] as const;
const MOVE_KEY = ['crm-move'] as const;

export function usePipeline(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: pipelineKey,
    queryFn: ({ signal }) => api<PipelineResponse>('/crm/pipeline', { signal }),
    enabled: options.enabled ?? true,
  });
}

export function useBoard(params: BoardParams, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: boardKey(params),
    queryFn: ({ signal }) => api<BoardResponse>('/crm/board', { query: params, signal }),
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
  });
}

/**
 * O quadro depois de mover `dealId` para `stageId`, logo abaixo de `previousDealId` (`null` =
 * topo). Só reorganiza o que a API devolveu: posição, totais em R$ e demais contas ficam com a
 * API (a revalidação traz os valores definitivos); a contagem da coluna acompanha o card.
 */
export function applyMove(
  board: BoardResponse,
  dealId: string,
  stageId: string,
  previousDealId: string | null,
): BoardResponse {
  let moving: DealCard | undefined;
  for (const column of board.stages) {
    moving ??= column.deals.find((deal) => deal.id === dealId);
  }
  if (!moving) return board;
  const fromStageId = moving.stageId;
  const target = board.stages.find((column) => column.stage.id === stageId);
  if (!target) return board;
  const card: DealCard = {
    ...moving,
    stageId,
    status: target.stage.kind as StageKind,
  };

  return {
    stages: board.stages.map((column) => {
      let deals = column.deals.filter((deal) => deal.id !== dealId);
      let total = column.total;
      if (column.stage.id === fromStageId && fromStageId !== stageId) total -= 1;
      if (column.stage.id === stageId) {
        const index = previousDealId ? deals.findIndex((deal) => deal.id === previousDealId) : -1;
        deals = [...deals.slice(0, index + 1), card, ...deals.slice(index + 1)];
        if (fromStageId !== stageId) total += 1;
      }
      return { ...column, deals, total };
    }),
  };
}

/** Corpo de `PATCH /crm/deals/:id/move` (entrada do contrato `dealMoveBodySchema`) + o id. */
export interface MoveVariables {
  dealId: string;
  stageId: string;
  /** Card imediatamente acima na nova posição; `null` = topo. */
  previousDealId: string | null;
  /** Só para destino "perdido". */
  lostReason?: string;
}

/**
 * Mover/reordenar um card. `queryKey` é o quadro na tela (o otimista age só nele); sem quadro em
 * cache (ex.: detalhe da negociação) a mutação só chama a API e revalida.
 */
export function useMoveDeal(queryKey: QueryKey | null, options: { onApplied?: () => void } = {}) {
  const queryClient = useQueryClient();
  return useMutation<DealCard, Error, MoveVariables, { previous: BoardResponse | undefined }>({
    mutationKey: MOVE_KEY,
    mutationFn: ({ dealId, ...body }) =>
      api<DealCard>(`/crm/deals/${dealId}/move`, { method: 'PATCH', body }),
    onMutate: async ({ dealId, stageId, previousDealId }) => {
      if (!queryKey) {
        options.onApplied?.();
        return { previous: undefined };
      }
      // Uma revalidação em voo não pode sobrescrever o card já movido.
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<BoardResponse>(queryKey);
      if (previous) {
        queryClient.setQueryData<BoardResponse>(
          queryKey,
          applyMove(previous, dealId, stageId, previousDealId),
        );
      }
      options.onApplied?.();
      return { previous };
    },
    onError: (error, _vars, context) => {
      if (queryKey && context?.previous) queryClient.setQueryData(queryKey, context.previous);
      toast.error({ title: 'Não foi possível mover o card.', description: errorMessage(error) });
    },
    onSettled: async () => {
      // Com outro mover em andamento, revalidar agora traria o quadro sem o card dele.
      if (queryClient.isMutating({ mutationKey: MOVE_KEY }) > 1) return;
      await Promise.all(
        [RESOURCES.board, RESOURCES.deals, RESOURCES.pipeline].map((name) =>
          queryClient.invalidateQueries({ queryKey: [name] }),
        ),
      );
    },
  });
}
