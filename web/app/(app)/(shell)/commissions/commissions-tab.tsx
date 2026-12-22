'use client';

// Aba Comissões: totais do período (GET /commissions/summary), filtros por status, tipo e
// competência, lista com detalhe em gaveta e "Liquidar" nas pendentes. Nenhuma soma é feita aqui.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { CommissionResponse, CommissionsSummaryResponse } from '@brokia/shared';
import { DataTable, RowAction } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { commissionColumns } from '@/components/domain/commissions/commission-columns';
import { SettleCommissionDialog } from '@/components/domain/commissions/commission-dialogs';
import { CommissionDrawer } from '@/components/domain/commissions/commission-drawer';
import { PERIOD_OPTIONS, periodRange } from '@/components/domain/commissions/period';
import { TotalsStrip } from '@/components/domain/commissions/totals-strip';
import { EmptyState } from '@/components/ui/empty-state';
import { useListParams } from '@/hooks/use-list-params';
import { useResourceList } from '@/hooks/use-resource';
import { api } from '@/lib/api-client';
import { optionLabel, COMMISSION_KIND_OPTIONS, COMMISSION_STATUS_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

function useSummary(range: { from?: string; to?: string }) {
  const query = { competenceFrom: range.from, competenceTo: range.to };
  return useQuery({
    queryKey: [RESOURCES.commissions, 'summary', query],
    queryFn: ({ signal }) =>
      api<CommissionsSummaryResponse>('/commissions/summary', { query, signal }),
  });
}

export function CommissionsTab({ canSettle }: { canSettle: boolean }) {
  const params = useListParams({
    filters: ['status', 'kind', 'period'] as const,
    defaultSort: 'competenceDate:desc',
  });
  const [opened, setOpened] = useState<CommissionResponse | null>(null);
  const [settling, setSettling] = useState<CommissionResponse | null>(null);

  const { period, ...rest } = params.query;
  const range = periodRange(String(period ?? ''));
  const list = useResourceList<CommissionResponse>(RESOURCES.commissions, {
    ...rest,
    competenceFrom: range.from,
    competenceTo: range.to,
  });
  const summary = useSummary(range);
  const s = summary.data;
  const periodLabel = params.filters.period
    ? optionLabel(PERIOD_OPTIONS, params.filters.period)
    : 'Todo o período';

  return (
    <>
      <TotalsStrip
        title={`Totais · ${periodLabel}`}
        items={[
          { label: 'Recebido', value: s?.received, hint: 'Regulares liquidadas' },
          { label: 'A receber', value: s?.receivable, hint: 'Regulares pendentes' },
          { label: 'Estornos', value: s?.reversals, hint: 'Cancelamentos e restituições' },
          { label: 'Líquido', value: s?.net, highlight: true },
          { label: 'Previsto', value: s?.expected, hint: 'Parcelas em aberto' },
        ]}
      />

      <FilterBar
        filters={[
          {
            name: 'status',
            label: 'Status',
            allLabel: 'Todos os status',
            options: COMMISSION_STATUS_OPTIONS,
            value: params.filters.status,
            onChange: (v) => params.setFilter('status', v),
          },
          {
            name: 'kind',
            label: 'Tipo',
            allLabel: 'Todos os tipos',
            options: COMMISSION_KIND_OPTIONS,
            value: params.filters.kind,
            onChange: (v) => params.setFilter('kind', v),
          },
          {
            name: 'period',
            label: 'Competência',
            allLabel: 'Todo o período',
            options: PERIOD_OPTIONS,
            value: params.filters.period,
            onChange: (v) => params.setFilter('period', v),
          },
        ]}
        hasActiveFilters={params.hasActiveFilters}
        onClear={params.clear}
      />

      <DataTable
        label="Comissões"
        columns={commissionColumns()}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(c) => c.id}
        onRowClick={setOpened}
        rowActions={
          canSettle
            ? (c) =>
                c.status === 'PENDING' ? (
                  <RowAction
                    icon="lucide:check"
                    label={`Liquidar a comissão da apólice ${c.policy.policyNumber}`}
                    onClick={() => setSettling(c)}
                  />
                ) : null
            : undefined
        }
        sort={params.sort}
        onSortChange={params.setSort}
        onPageChange={params.setPage}
        empty={
          params.hasActiveFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nenhuma comissão encontrada"
              description="Ajuste os filtros ou limpe-os para ver todas."
            />
          ) : (
            <EmptyState
              icon="lucide:wallet"
              title="Nenhuma comissão ainda"
              description="A comissão é gerada quando uma parcela de apólice é paga."
            />
          )
        }
      />

      {opened && (
        <CommissionDrawer
          commission={opened}
          canSettle={canSettle}
          onSettle={(c) => {
            setOpened(null);
            setSettling(c);
          }}
          onClose={() => setOpened(null)}
        />
      )}
      {settling && (
        <SettleCommissionDialog commission={settling} onClose={() => setSettling(null)} />
      )}
    </>
  );
}
