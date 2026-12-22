'use client';

// Lista de endossos (PRD, seções 9.10 e 12.3): filtros de status e tipo, paginação no servidor
// (a API ordena pelos mais recentes). Com `?policyId=` mostra só os da apólice. Agente e produtor
// veem só a própria carteira (a API filtra). Novo endosso nasce sempre de uma apólice vigente.
import type { EndorsementResponse } from '@brokia/shared';
import { DataTable } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { endorsementColumns } from '@/components/domain/post-sale/endorsement-columns';
import { PageHeader } from '@/components/layout/page-header';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useListParams } from '@/hooks/use-list-params';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceList } from '@/hooks/use-resource';
import { ENDORSEMENT_STATUS_OPTIONS, ENDORSEMENT_TYPE_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

const columns = endorsementColumns({ showPolicy: true });

export function EndorsementsList() {
  const { can } = usePermissions();
  const params = useListParams({ filters: ['status', 'type', 'policyId'] as const });
  const list = useResourceList<EndorsementResponse>(RESOURCES.endorsements, params.query);
  const canCreate = can('endorsement', 'create');

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Pós-venda"
        title={
          <>
            Endossos <span className="text-forest-800">das apólices</span>
          </>
        }
        description="Alterações durante a vigência: dados cadastrais, itens, coberturas e prêmio."
        actions={
          canCreate && (
            <ButtonLink href="/endorsements/new" variant="dark" icon="lucide:plus">
              Novo endosso
            </ButtonLink>
          )
        }
      />

      <FilterBar
        filters={[
          {
            name: 'status',
            label: 'Status',
            allLabel: 'Todos os status',
            options: ENDORSEMENT_STATUS_OPTIONS,
            value: params.filters.status,
            onChange: (v) => params.setFilter('status', v),
          },
          {
            name: 'type',
            label: 'Tipo',
            allLabel: 'Todos os tipos',
            options: ENDORSEMENT_TYPE_OPTIONS,
            value: params.filters.type,
            onChange: (v) => params.setFilter('type', v),
          },
        ]}
        hasActiveFilters={params.hasActiveFilters}
        onClear={params.clear}
      />

      <DataTable
        label="Endossos"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(e) => e.id}
        rowHref={(e) => `/endorsements/${e.id}`}
        cardTitle={(e) => (
          <span className="flex flex-col">
            <span>
              Endosso nº <span className="font-mono">{e.number}</span>
            </span>
            <span className="text-xs font-normal text-forest-600">
              <span className="font-mono">{e.policy.policyNumber}</span> · {e.policy.client.name}
            </span>
          </span>
        )}
        onPageChange={params.setPage}
        empty={
          params.hasActiveFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nenhum endosso encontrado"
              description="Ajuste os filtros ou limpe-os para ver todos os endossos."
            />
          ) : (
            <EmptyState
              icon="lucide:file-text"
              title="Nenhum endosso ainda"
              description="Registre um endosso a partir de uma apólice vigente."
              action={
                canCreate && (
                  <ButtonLink href="/endorsements/new" variant="dark" icon="lucide:plus">
                    Novo endosso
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
