'use client';

// Seguradoras (PRD, seções 8.4 e 12.3): lista com busca e status; cadastro, edição e consulta em
// painel lateral. Todos os papéis consultam; owner, admin e manager editam.
import { useState } from 'react';
import type { InsurerResponse } from '@brokia/shared';
import { DataTable, type Column } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { RecordStatusBadge } from '@/components/domain/record-status';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useListParams } from '@/hooks/use-list-params';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceList } from '@/hooks/use-resource';
import { formatDocument, formatPercent } from '@/lib/format';
import { RECORD_STATUS_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';
import { InsurerDrawer } from './insurer-drawer';

const columns: Column<InsurerResponse>[] = [
  {
    key: 'name',
    header: 'Seguradora',
    sortField: 'name',
    cell: (i) => (
      <span className="flex flex-col">
        <span>{i.name}</span>
        {i.legalName && <span className="text-xs font-normal text-forest-600">{i.legalName}</span>}
      </span>
    ),
  },
  {
    key: 'cnpj',
    header: 'CNPJ',
    cell: (i) =>
      i.cnpj ? <span className="font-mono whitespace-nowrap">{formatDocument(i.cnpj)}</span> : '—',
  },
  {
    key: 'susep',
    header: 'SUSEP',
    hideBelow: 'lg',
    cell: (i) => (i.susepCode ? <span className="font-mono">{i.susepCode}</span> : '—'),
  },
  {
    key: 'commission',
    header: 'Comissão padrão',
    align: 'right',
    cell: (i) =>
      i.defaultCommissionRatePercent ? (
        <span className="font-mono text-forest-950">
          {formatPercent(i.defaultCommissionRatePercent)}
        </span>
      ) : (
        '—'
      ),
  },
  { key: 'status', header: 'Status', cell: (i) => <RecordStatusBadge status={i.status} /> },
];

export function InsurersList() {
  const { can } = usePermissions();
  const params = useListParams({ filters: ['status'] as const, defaultSort: 'name:asc' });
  const list = useResourceList<InsurerResponse>(RESOURCES.insurers, params.query);
  const [drawer, setDrawer] = useState<{ open: boolean; selected?: InsurerResponse }>({
    open: false,
  });
  const canCreate = can('insurer', 'create');
  const openNew = () => setDrawer({ open: true });

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Cadastros"
        title={
          <>
            Seguradoras <span className="text-forest-800">parceiras</span>
          </>
        }
        description="Companhias com que a corretora trabalha e a comissão padrão de cada uma."
        actions={
          canCreate && (
            <Button variant="dark" icon="lucide:plus" onClick={openNew}>
              Nova seguradora
            </Button>
          )
        }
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
            options: RECORD_STATUS_OPTIONS,
            value: params.filters.status,
            onChange: (v) => params.setFilter('status', v),
          },
        ]}
        hasActiveFilters={params.hasActiveFilters}
        onClear={params.clear}
      />

      <DataTable
        label="Seguradoras"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(i) => i.id}
        onRowClick={(i) => setDrawer({ open: true, selected: i })}
        sort={params.sort}
        onSortChange={params.setSort}
        onPageChange={params.setPage}
        empty={
          params.hasActiveFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nenhuma seguradora encontrada"
              description="Ajuste a busca ou limpe os filtros."
            />
          ) : (
            <EmptyState
              icon="lucide:landmark"
              title="Nenhuma seguradora cadastrada"
              description="Cadastre as seguradoras para usá-las nas propostas."
              action={
                canCreate && (
                  <Button variant="dark" icon="lucide:plus" onClick={openNew}>
                    Nova seguradora
                  </Button>
                )
              }
            />
          )
        }
      />

      <InsurerDrawer
        open={drawer.open}
        selected={drawer.selected}
        onClose={() => setDrawer((d) => ({ ...d, open: false }))}
      />
    </div>
  );
}
