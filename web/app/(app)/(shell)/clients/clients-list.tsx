'use client';

// Lista de clientes (PRD, seções 9.4 e 12.3): busca por nome, documento ou e-mail, filtros de
// tipo e status, ordenação e paginação no servidor. Produtor e agente veem só a própria carteira
// (a API filtra).
import { PERSON_TYPE_LABELS, type ClientListItem } from '@brokia/shared';
import { DataTable, type Column } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { RecordStatusBadge } from '@/components/domain/record-status';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useListParams } from '@/hooks/use-list-params';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceList } from '@/hooks/use-resource';
import { formatPersonDocument } from '@/lib/format';
import { PERSON_TYPE_OPTIONS, RECORD_STATUS_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

const columns: Column<ClientListItem>[] = [
  {
    key: 'name',
    header: 'Cliente',
    sortField: 'name',
    cell: (c) => (
      <span className="flex flex-col">
        <span>{c.name}</span>
        {c.tradeName && <span className="text-xs font-normal text-forest-600">{c.tradeName}</span>}
      </span>
    ),
  },
  {
    key: 'document',
    header: 'CPF/CNPJ',
    cell: (c) => (
      <span className="font-mono whitespace-nowrap">
        {formatPersonDocument(c.document, c.type)}
      </span>
    ),
  },
  {
    key: 'type',
    header: 'Tipo',
    hideBelow: 'xl',
    cell: (c) => <Badge tone="forest">{c.type === 'INDIVIDUAL' ? 'PF' : 'PJ'}</Badge>,
  },
  {
    key: 'city',
    header: 'Cidade',
    hideBelow: 'lg',
    cell: (c) => (c.city ? `${c.city}${c.state ? `/${c.state}` : ''}` : '—'),
  },
  {
    key: 'producer',
    header: 'Produtor',
    hideBelow: 'lg',
    cell: (c) => c.producer?.name ?? <span className="text-forest-500">Corretora</span>,
  },
  { key: 'status', header: 'Status', cell: (c) => <RecordStatusBadge status={c.status} /> },
];

export function ClientsList() {
  const { can } = usePermissions();
  const params = useListParams({ filters: ['type', 'status'] as const, defaultSort: 'name:asc' });
  const list = useResourceList<ClientListItem>(RESOURCES.clients, params.query);
  const canCreate = can('client', 'create');

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Carteira"
        title={
          <>
            Clientes <span className="text-forest-800">da corretora</span>
          </>
        }
        description="Pessoas físicas e jurídicas atendidas, com os itens que elas seguram."
        actions={
          canCreate && (
            <ButtonLink href="/clients/new" variant="dark" icon="lucide:plus">
              Novo cliente
            </ButtonLink>
          )
        }
      />

      <FilterBar
        search={params.q}
        onSearch={params.setSearch}
        searchPlaceholder="Buscar por nome, CPF/CNPJ ou e-mail"
        filters={[
          {
            name: 'type',
            label: 'Tipo',
            allLabel: 'Todos os tipos',
            options: PERSON_TYPE_OPTIONS,
            value: params.filters.type,
            onChange: (v) => params.setFilter('type', v),
          },
          {
            name: 'status',
            label: 'Status',
            allLabel: 'Todos os status',
            options: RECORD_STATUS_OPTIONS,
            value: params.filters.status,
            onChange: (v) => params.setFilter('status', v),
          },
        ]}
        hasActiveFilters={params.hasActiveFilters}
        onClear={params.clear}
      />

      <DataTable
        label="Clientes"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(c) => c.id}
        rowHref={(c) => `/clients/${c.id}`}
        cardTitle={(c) => (
          <span className="flex flex-col">
            {c.name}
            <span className="text-xs font-normal text-forest-600">
              {PERSON_TYPE_LABELS[c.type]}
            </span>
          </span>
        )}
        sort={params.sort}
        onSortChange={params.setSort}
        onPageChange={params.setPage}
        empty={
          params.hasActiveFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nenhum cliente encontrado"
              description="Ajuste a busca ou limpe os filtros para ver toda a carteira."
            />
          ) : (
            <EmptyState
              icon="lucide:users"
              title="Nenhum cliente ainda"
              description="Cadastre o primeiro cliente para começar a montar a carteira."
              action={
                canCreate && (
                  <ButtonLink href="/clients/new" variant="dark" icon="lucide:plus">
                    Novo cliente
                  </ButtonLink>
                )
              }
            />
          )
        }
      />
    </div>
  );
}
