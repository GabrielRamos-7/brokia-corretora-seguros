'use client';

// Lista de sinistros (PRD, seções 9.11 e 12.3): busca por número, cliente ou nº da seguradora,
// filtro de status, ordenação e paginação no servidor. Agente e produtor veem só a própria
// carteira (a API filtra). Todos os papéis podem abrir sinistro.
import type { ClaimListItem } from '@brokia/shared';
import { DataTable } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { claimColumns } from '@/components/domain/post-sale/claim-columns';
import { PageHeader } from '@/components/layout/page-header';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useListParams } from '@/hooks/use-list-params';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceList } from '@/hooks/use-resource';
import { CLAIM_STATUS_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

const columns = claimColumns({ showClient: true, showPolicy: true });

export function ClaimsList() {
  const { can } = usePermissions();
  const params = useListParams({
    filters: ['status', 'policyId', 'clientId'] as const,
    defaultSort: 'createdAt:desc',
  });
  const list = useResourceList<ClaimListItem>(RESOURCES.claims, params.query);
  const canCreate = can('claim', 'create');

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Pós-venda"
        title={
          <>
            Sinistros <span className="text-forest-800">da carteira</span>
          </>
        }
        description="Da comunicação à indenização: acompanhe cada ocorrência com a seguradora."
        actions={
          canCreate && (
            <ButtonLink href="/claims/new" variant="dark" icon="lucide:siren">
              Abrir sinistro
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
            options: CLAIM_STATUS_OPTIONS,
            value: params.filters.status,
            onChange: (v) => params.setFilter('status', v),
          },
        ]}
        hasActiveFilters={params.hasActiveFilters}
        onClear={params.clear}
      />

      <DataTable
        label="Sinistros"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(c) => c.id}
        rowHref={(c) => `/claims/${c.id}`}
        cardTitle={(c) => (
          <span className="flex flex-col">
            <span className="font-mono">{c.number}</span>
            <span className="text-xs font-normal text-forest-600">{c.client.name}</span>
          </span>
        )}
        sort={params.sort}
        onSortChange={params.setSort}
        onPageChange={params.setPage}
        empty={
          params.hasActiveFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nenhum sinistro encontrado"
              description="Ajuste a busca ou limpe os filtros para ver todos os sinistros."
            />
          ) : (
            <EmptyState
              icon="lucide:siren"
              title="Nenhum sinistro registrado"
              description="Quando um cliente comunicar uma ocorrência, abra o sinistro a partir da apólice."
              action={
                canCreate && (
                  <ButtonLink href="/claims/new" variant="dark" icon="lucide:siren">
                    Abrir sinistro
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
