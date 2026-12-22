'use client';

// Extrato do beneficiário (PRD, seções 8.12.4 e 12.3): o agente ou produtor vê só os próprios
// repasses (a API restringe pelo cadastro vinculado ao usuário), com os totais do período
// calculados pela API: recebido, liberado, aguardando a seguradora, estornos e saldo a receber.
import { splitColumns } from '@/components/domain/commissions/commission-columns';
import { PERIOD_OPTIONS, periodRange } from '@/components/domain/commissions/period';
import { SplitTotalsStrip, useSplitsPage } from '@/components/domain/commissions/splits-data';
import { DataTable } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { NoAccess } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { useListParams } from '@/hooks/use-list-params';
import { usePermissions } from '@/hooks/use-permissions';
import { COMMISSION_KIND_OPTIONS, optionLabel, SPLIT_STATUS_OPTIONS } from '@/lib/options';

export function MySplits() {
  const { can, role } = usePermissions();
  const params = useListParams({
    filters: ['status', 'kind', 'period'] as const,
    defaultSort: 'competenceDate:desc',
  });
  const allowed = (role === 'agent' || role === 'producer') && can('commissionSplit', 'read');

  const { period, ...rest } = params.query;
  const range = periodRange(String(period ?? ''));
  const list = useSplitsPage({ ...rest, from: range.from, to: range.to }, { enabled: allowed });

  if (!allowed) return <NoAccess />;

  const periodLabel = params.filters.period
    ? optionLabel(PERIOD_OPTIONS, params.filters.period)
    : 'Todo o período';

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Financeiro"
        title={
          <>
            Meus <span className="text-forest-800">repasses</span>
          </>
        }
        description="Sua parte das comissões. O repasse fica liberado quando a corretora recebe a comissão da seguradora; estornos de cancelamentos e restituições são descontados."
      />

      <SplitTotalsStrip totals={list.data?.totals} beneficiary title={`Extrato · ${periodLabel}`} />

      <FilterBar
        filters={[
          {
            name: 'period',
            label: 'Competência',
            allLabel: 'Todo o período',
            options: PERIOD_OPTIONS,
            value: params.filters.period,
            onChange: (v) => params.setFilter('period', v),
          },
          {
            name: 'status',
            label: 'Status',
            allLabel: 'Todos os status',
            options: SPLIT_STATUS_OPTIONS,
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
        ]}
        hasActiveFilters={params.hasActiveFilters}
        onClear={params.clear}
      />

      <DataTable
        label="Meus repasses"
        columns={splitColumns({ withPartner: false })}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(s) => s.id}
        sort={params.sort}
        onSortChange={params.setSort}
        onPageChange={params.setPage}
        empty={
          params.hasActiveFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nenhum repasse encontrado"
              description="Ajuste os filtros ou limpe-os para ver o extrato inteiro."
            />
          ) : (
            <EmptyState
              icon="lucide:wallet"
              title="Nenhum repasse ainda"
              description="Quando uma parcela de apólice da sua carteira for paga, o seu repasse aparece aqui."
            />
          )
        }
      />
    </div>
  );
}
