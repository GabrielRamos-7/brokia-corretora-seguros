'use client';

// Ramos (PRD, seções 8.4 e 12.3): lista com busca e status; cadastro em painel lateral; o
// detalhe de cada ramo traz o catálogo de coberturas.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { LineResponse } from '@brokia/shared';
import { DataTable, type Column } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { RecordStatusBadge } from '@/components/domain/record-status';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useListParams } from '@/hooks/use-list-params';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceList } from '@/hooks/use-resource';
import { formatPercent } from '@/lib/format';
import { RECORD_STATUS_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';
import { LineDrawer } from './line-drawer';

const columns: Column<LineResponse>[] = [
  {
    key: 'name',
    header: 'Ramo',
    sortField: 'name',
    cell: (l) => (
      <span className="flex flex-col">
        <span>{l.name}</span>
        {l.description && (
          <span className="line-clamp-1 text-xs font-normal text-forest-600">{l.description}</span>
        )}
      </span>
    ),
  },
  {
    key: 'code',
    header: 'Código',
    sortField: 'code',
    cell: (l) => (
      <span className="rounded-md bg-emerald-100/50 px-2 py-0.5 font-mono text-xs font-bold text-emerald-700">
        {l.code}
      </span>
    ),
  },
  {
    key: 'iof',
    header: 'IOF',
    align: 'right',
    cell: (l) => (
      <span className="font-mono text-forest-950">{formatPercent(l.iofRatePercent)}</span>
    ),
  },
  {
    key: 'coverages',
    header: 'Coberturas',
    align: 'right',
    cell: (l) => <span className="font-mono">{l.coveragesCount}</span>,
  },
  { key: 'status', header: 'Status', cell: (l) => <RecordStatusBadge status={l.status} /> },
];

export function LinesList() {
  const router = useRouter();
  const { can } = usePermissions();
  const params = useListParams({ filters: ['status'] as const, defaultSort: 'name:asc' });
  const list = useResourceList<LineResponse>(RESOURCES.lines, params.query);
  const [creating, setCreating] = useState(false);
  const canCreate = can('insurer', 'create');

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Cadastros"
        title={
          <>
            Ramos <span className="text-forest-800">e coberturas</span>
          </>
        }
        description="Ramos de seguro, alíquota de IOF e o catálogo de coberturas de cada um."
        actions={
          canCreate && (
            <Button variant="dark" icon="lucide:plus" onClick={() => setCreating(true)}>
              Novo ramo
            </Button>
          )
        }
      />

      <FilterBar
        search={params.q}
        onSearch={params.setSearch}
        searchPlaceholder="Buscar por código ou nome"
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
        label="Ramos"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(l) => l.id}
        rowHref={(l) => `/lines/${l.id}`}
        sort={params.sort}
        onSortChange={params.setSort}
        onPageChange={params.setPage}
        empty={
          params.hasActiveFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nenhum ramo encontrado"
              description="Ajuste a busca ou limpe os filtros."
            />
          ) : (
            <EmptyState
              icon="lucide:layers"
              title="Nenhum ramo cadastrado"
              description="Cadastre os ramos com que a corretora trabalha e as coberturas de cada um."
              action={
                canCreate && (
                  <Button variant="dark" icon="lucide:plus" onClick={() => setCreating(true)}>
                    Novo ramo
                  </Button>
                )
              }
            />
          )
        }
      />

      <LineDrawer
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(line) => router.push(`/lines/${line.id}`)}
      />
    </div>
  );
}
