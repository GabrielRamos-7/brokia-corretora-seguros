'use client';

// Lista de propostas (PRD, seções 9.8 e 12.3): busca por número, cliente ou número da seguradora,
// filtros de status, seguradora e ramo, ordenação e paginação no servidor. Agente e produtor veem
// só a própria carteira (a API filtra).
import type { ProposalListItem } from '@brokia/shared';
import { useInsurerOptions, useLineOptions } from '@/components/domain/catalog-options';
import { DataTable } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { proposalColumns } from '@/components/domain/proposals/proposal-columns';
import { PageHeader } from '@/components/layout/page-header';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useListParams } from '@/hooks/use-list-params';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceList } from '@/hooks/use-resource';
import { PROPOSAL_STATUS_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

const columns = proposalColumns({ showClient: true });

export function ProposalsList() {
  const { can } = usePermissions();
  const params = useListParams({
    filters: ['status', 'insurerId', 'lineId', 'clientId'] as const,
    defaultSort: 'createdAt:desc',
  });
  const list = useResourceList<ProposalListItem>(RESOURCES.proposals, params.query);
  const insurers = useInsurerOptions();
  const lines = useLineOptions();
  const canCreate = can('proposal', 'create');

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Comercial"
        title={
          <>
            Propostas <span className="text-forest-800">em negociação</span>
          </>
        }
        description="Do rascunho à aprovação da seguradora; as aprovadas viram apólice."
        actions={
          canCreate && (
            <ButtonLink href="/proposals/new" variant="dark" icon="lucide:plus">
              Nova proposta
            </ButtonLink>
          )
        }
      />

      <FilterBar
        search={params.q}
        onSearch={params.setSearch}
        searchPlaceholder="Buscar por número, cliente ou nº da seguradora"
        filters={[
          {
            name: 'status',
            label: 'Status',
            allLabel: 'Todos os status',
            options: PROPOSAL_STATUS_OPTIONS,
            value: params.filters.status,
            onChange: (v) => params.setFilter('status', v),
          },
          {
            name: 'insurerId',
            label: 'Seguradora',
            allLabel: 'Todas as seguradoras',
            options: insurers,
            value: params.filters.insurerId,
            onChange: (v) => params.setFilter('insurerId', v),
          },
          {
            name: 'lineId',
            label: 'Ramo',
            allLabel: 'Todos os ramos',
            options: lines,
            value: params.filters.lineId,
            onChange: (v) => params.setFilter('lineId', v),
          },
        ]}
        hasActiveFilters={params.hasActiveFilters}
        onClear={params.clear}
      />

      <DataTable
        label="Propostas"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(p) => p.id}
        rowHref={(p) => `/proposals/${p.id}`}
        cardTitle={(p) => (
          <span className="flex flex-col">
            <span className="font-mono">{p.number}</span>
            <span className="text-xs font-normal text-forest-600">{p.client.name}</span>
          </span>
        )}
        sort={params.sort}
        onSortChange={params.setSort}
        onPageChange={params.setPage}
        empty={
          params.hasActiveFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nenhuma proposta encontrada"
              description="Ajuste a busca ou limpe os filtros para ver todas as propostas."
            />
          ) : (
            <EmptyState
              icon="lucide:file-pen-line"
              title="Nenhuma proposta ainda"
              description="Monte a primeira proposta com o cliente, a seguradora, o ramo e os itens a segurar."
              action={
                canCreate && (
                  <ButtonLink href="/proposals/new" variant="dark" icon="lucide:plus">
                    Nova proposta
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
