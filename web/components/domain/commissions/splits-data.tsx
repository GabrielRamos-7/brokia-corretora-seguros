'use client';

// Listagem de repasses com os totais do filtro (GET /commission-splits devolve `totals` junto da
// página). Usada pela aba Repasses, por /my-splits e pela aba Comissões da apólice.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { SplitPageResponse, SplitTotals } from '@brokia/shared';
import { api } from '@/lib/api-client';
import { RESOURCES } from '@/lib/query-client';
import type { ListQuery } from '@/hooks/use-resource';
import { TotalsStrip } from './totals-strip';

export function useSplitsPage(query: ListQuery, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: [RESOURCES.commissionSplits, query],
    queryFn: ({ signal }) => api<SplitPageResponse>('/commission-splits', { query, signal }),
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
  });
}

/** Totais dos repasses. `beneficiary` troca os rótulos para a visão de quem recebe. */
export function SplitTotalsStrip({
  totals,
  beneficiary,
  title,
}: {
  totals: SplitTotals | undefined;
  beneficiary?: boolean;
  title?: string;
}) {
  return (
    <TotalsStrip
      title={title}
      items={[
        { label: beneficiary ? 'Recebido' : 'Pago', value: totals?.paid },
        {
          label: beneficiary ? 'Liberado para receber' : 'Liberado para pagar',
          value: totals?.payable,
          hint: 'Comissão já recebida da seguradora',
        },
        {
          label: 'Aguardando seguradora',
          value: totals?.awaitingInsurer,
          hint: 'Comissão ainda não recebida',
        },
        { label: 'Estornos a descontar', value: totals?.reversalsToDeduct },
        {
          label: beneficiary ? 'Saldo a receber' : 'Saldo a pagar',
          value: totals?.balance,
          highlight: true,
        },
      ]}
    />
  );
}
