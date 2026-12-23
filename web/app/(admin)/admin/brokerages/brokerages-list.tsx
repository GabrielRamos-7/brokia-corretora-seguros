'use client';

// Corretoras da plataforma (PRD, seção 9.19): busca por nome, razão social ou CNPJ; filtros de
// status, plano e período de criação; contadores prontos da API. A linha leva ao detalhe, onde
// ficam suspender/reativar e trocar o plano.
import type { AdminBrokerageItem } from '@brokia/shared';
import { BrokerageStatusBadge, PlanBadge } from '@/components/admin/admin-badges';
import { BROKERAGE_STATUS_OPTIONS, PLAN_OPTIONS } from '@/components/admin/admin-options';
import { DataTable, type Column } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { PERIOD_OPTIONS, periodRange } from '@/components/domain/commissions/period';
import { PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { useListParams } from '@/hooks/use-list-params';
import { useResourceList } from '@/hooks/use-resource';
import { formatDate, formatDocument, formatInt } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

const columns: Column<AdminBrokerageItem>[] = [
  {
    key: 'name',
    header: 'Corretora',
    sortField: 'name',
    cell: (b) => (
      <span className="flex min-w-0 flex-col">
        <span>{b.name}</span>
        <span className="truncate text-xs font-normal text-forest-600">{b.legalName}</span>
      </span>
    ),
  },
  {
    key: 'cnpj',
    header: 'CNPJ',
    cell: (b) => <span className="font-mono whitespace-nowrap">{formatDocument(b.cnpj)}</span>,
  },
  {
    key: 'place',
    header: 'Cidade',
    hideBelow: '2xl',
    cell: (b) => (b.city ? `${b.city}${b.state ? `/${b.state}` : ''}` : '—'),
  },
  {
    key: 'members',
    header: 'Membros',
    align: 'right',
    hideBelow: 'xl',
    cell: (b) => <span className="font-mono">{formatInt(b.counts.members)}</span>,
  },
  {
    key: 'clients',
    header: 'Clientes',
    align: 'right',
    hideBelow: '2xl',
    cell: (b) => <span className="font-mono">{formatInt(b.counts.clients)}</span>,
  },
  {
    key: 'policies',
    header: 'Apólices vigentes',
    align: 'right',
    hideBelow: 'xl',
    cell: (b) => <span className="font-mono">{formatInt(b.counts.activePolicies)}</span>,
  },
  { key: 'plan', header: 'Plano', cell: (b) => <PlanBadge plan={b.plan} /> },
  { key: 'status', header: 'Status', cell: (b) => <BrokerageStatusBadge status={b.status} /> },
  {
    key: 'createdAt',
    header: 'Criada em',
    sortField: 'createdAt',
    hideBelow: '2xl',
    cell: (b) => <span className="font-mono whitespace-nowrap">{formatDate(b.createdAt)}</span>,
  },
];

export function BrokeragesList() {
  const params = useListParams({
    filters: ['status', 'plan', 'period'] as const,
    defaultSort: 'createdAt:desc',
  });
  const { period, ...rest } = params.query;
  const range = periodRange(String(period ?? ''));
  const list = useResourceList<AdminBrokerageItem>(RESOURCES.adminBrokerages, {
    ...rest,
    createdFrom: range.from,
    createdTo: range.to,
  });

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Plataforma"
        title={
          <>
            Corretoras <span className="text-forest-800">cadastradas</span>
          </>
        }
        description="Todas as corretoras da Brokia, com plano, status e volume de carteira."
      />

      <FilterBar
        search={params.q}
        onSearch={params.setSearch}
        searchPlaceholder="Buscar por nome, razão social ou CNPJ"
        filters={[
          {
            name: 'status',
            label: 'Status',
            allLabel: 'Todos os status',
            options: BROKERAGE_STATUS_OPTIONS,
            value: params.filters.status,
            onChange: (v) => params.setFilter('status', v),
          },
          {
            name: 'plan',
            label: 'Plano',
            allLabel: 'Todos os planos',
            options: PLAN_OPTIONS,
            value: params.filters.plan,
            onChange: (v) => params.setFilter('plan', v),
          },
          {
            name: 'period',
            label: 'Criada em',
            allLabel: 'Qualquer data',
            options: PERIOD_OPTIONS,
            value: params.filters.period,
            onChange: (v) => params.setFilter('period', v),
          },
        ]}
        hasActiveFilters={params.hasActiveFilters}
        onClear={params.clear}
      />

      <DataTable
        label="Corretoras"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(b) => b.id}
        rowHref={(b) => `/admin/brokerages/${b.id}`}
        sort={params.sort}
        onSortChange={params.setSort}
        onPageChange={params.setPage}
        empty={
          params.hasActiveFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nenhuma corretora encontrada"
              description="Ajuste a busca ou limpe os filtros."
            />
          ) : (
            <EmptyState
              icon="lucide:building-2"
              title="Nenhuma corretora cadastrada"
              description="As corretoras aparecem aqui assim que alguém conclui o cadastro."
            />
          )
        }
      />
    </div>
  );
}
