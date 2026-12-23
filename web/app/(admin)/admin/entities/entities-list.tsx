'use client';

// Consulta de entidades de todas as corretoras (PRD, seção 9.19): somente leitura, por tipo
// (allowlist da API), com busca, status do tipo escolhido, período de criação e corretora. Cada
// consulta gera a auditoria `admin.read` na API.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import {
  ADMIN_ENTITIES,
  ADMIN_ENTITY_LABELS,
  type AdminEntity,
  type AdminEntityItem,
} from '@brokia/shared';
import { ENTITY_OPTIONS, ENTITY_STATUS_OPTIONS } from '@/components/admin/admin-options';
import { BrokerageFilterChip } from '@/components/admin/brokerage-filter-chip';
import { DataTable, type Column } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { PERIOD_OPTIONS, periodRange } from '@/components/domain/commissions/period';
import { StatusBadge } from '@/components/domain/status-badge';
import { PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { useListParams } from '@/hooks/use-list-params';
import { api, type Paginated } from '@/lib/api-client';
import { formatDate, formatDateOnly, formatMoney } from '@/lib/format';
import { optionLabel } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

function isEntity(value: string): value is AdminEntity {
  return (ADMIN_ENTITIES as readonly string[]).includes(value);
}

function columnsFor(entity: AdminEntity): Column<AdminEntityItem>[] {
  return [
    {
      key: 'reference',
      header: 'Registro',
      cell: (e) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{e.reference}</span>
          {e.description && (
            <span className="truncate text-xs font-normal text-forest-600">{e.description}</span>
          )}
        </span>
      ),
    },
    { key: 'brokerage', header: 'Corretora', hideBelow: 'lg', cell: (e) => e.brokerage.name },
    {
      key: 'status',
      header: 'Status',
      cell: (e) =>
        e.status ? (
          <StatusBadge status={e.status}>
            {optionLabel(ENTITY_STATUS_OPTIONS[entity], e.status) || e.status}
          </StatusBadge>
        ) : (
          '—'
        ),
    },
    {
      key: 'amount',
      header: 'Valor',
      align: 'right',
      hideBelow: 'xl',
      cell: (e) =>
        e.amount ? (
          <span className="font-mono whitespace-nowrap text-forest-950">
            {formatMoney(e.amount)}
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'date',
      header: 'Data',
      hideBelow: 'xl',
      cell: (e) => (e.date ? <span className="font-mono">{formatDateOnly(e.date)}</span> : '—'),
    },
    {
      key: 'createdAt',
      header: 'Criado em',
      hideBelow: '2xl',
      cell: (e) => <span className="font-mono">{formatDate(e.createdAt)}</span>,
    },
  ];
}

export function EntitiesList() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useListParams({
    filters: ['entity', 'status', 'period', 'brokerageId'] as const,
  });
  // Troca de entidade numa navegação só: o status da entidade anterior não vale para a nova
  // (a API responderia 400), então sai junto; corretora e período continuam.
  const changeEntity = (next: string) => {
    const search = new URLSearchParams();
    if (next !== 'clients') search.set('entity', next);
    if (params.filters.period) search.set('period', params.filters.period);
    if (params.filters.brokerageId) search.set('brokerageId', params.filters.brokerageId);
    const qs = search.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const entity: AdminEntity = isEntity(params.filters.entity) ? params.filters.entity : 'clients';
  const range = periodRange(params.filters.period);
  const query = {
    page: params.page,
    pageSize: 20,
    q: params.q.trim() || undefined,
    status: params.filters.status || undefined,
    brokerageId: params.filters.brokerageId || undefined,
    from: range.from,
    to: range.to,
  };
  const list = useQuery({
    queryKey: [RESOURCES.adminEntities, entity, query],
    queryFn: ({ signal }) =>
      api<Paginated<AdminEntityItem>>(`/admin/entities/${entity}`, { query, signal }),
    placeholderData: keepPreviousData,
  });

  const brokerageId = params.filters.brokerageId;
  const brokerageName = brokerageId
    ? list.data?.data.find((e) => e.brokerage.id === brokerageId)?.brokerage.name
    : undefined;
  const label = ADMIN_ENTITY_LABELS[entity];
  const hasFilters = !!(params.q || params.filters.status || params.filters.period || brokerageId);

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Plataforma"
        title={
          <>
            Entidades <span className="text-forest-800">das corretoras</span>
          </>
        }
        description="Consulta somente leitura dos dados de negócio. Cada consulta fica registrada na auditoria."
      />

      <FilterBar
        leading={
          <Select
            aria-label="Entidade"
            value={entity}
            onChange={(event) => changeEntity(event.target.value)}
            options={ENTITY_OPTIONS}
          />
        }
        search={params.q}
        onSearch={params.setSearch}
        searchPlaceholder={`Buscar em ${label.toLowerCase()}`}
        filters={[
          {
            name: 'status',
            label: 'Status',
            allLabel: 'Todos os status',
            options: ENTITY_STATUS_OPTIONS[entity],
            value: params.filters.status,
            onChange: (v) => params.setFilter('status', v),
          },
          {
            name: 'period',
            label: 'Criado em',
            allLabel: 'Qualquer data',
            options: PERIOD_OPTIONS,
            value: params.filters.period,
            onChange: (v) => params.setFilter('period', v),
          },
        ]}
        hasActiveFilters={hasFilters}
        onClear={() =>
          router.replace(entity === 'clients' ? pathname : `${pathname}?entity=${entity}`, {
            scroll: false,
          })
        }
        trailing={
          brokerageId ? (
            <BrokerageFilterChip
              name={brokerageName}
              onClear={() => params.setFilter('brokerageId', '')}
            />
          ) : undefined
        }
      />

      <DataTable
        label={label}
        columns={columnsFor(entity)}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(e) => e.id}
        onPageChange={params.setPage}
        empty={
          hasFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nada encontrado"
              description="Ajuste a busca ou limpe os filtros."
            />
          ) : (
            <EmptyState
              icon="lucide:layers"
              title={`Nenhum registro em ${label.toLowerCase()}`}
              description="Os registros das corretoras aparecem aqui assim que são criados."
            />
          )
        }
      />
    </div>
  );
}
