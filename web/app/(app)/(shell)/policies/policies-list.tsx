'use client';

// Lista de apólices (PRD, seções 9.9 e 12.3): busca por número, cliente ou documento, filtros de
// status, seguradora e ramo, ordenação e paginação no servidor. Apólices nascem só da proposta
// aprovada, por isso não há botão de cadastro aqui.
import type { PolicyListItem } from '@brokia/shared';
import { useInsurerOptions, useLineOptions } from '@/components/domain/catalog-options';
import { DataTable } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { policyColumns } from '@/components/domain/policies/policy-columns';
import { PageHeader } from '@/components/layout/page-header';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useListParams } from '@/hooks/use-list-params';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceList } from '@/hooks/use-resource';
import { todayDateOnly } from '@/lib/format';
import { POLICY_STATUS_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

export function PoliciesList() {
  const { can } = usePermissions();
  const params = useListParams({
    filters: ['status', 'insurerId', 'lineId', 'clientId'] as const,
    defaultSort: 'createdAt:desc',
  });
  const list = useResourceList<PolicyListItem>(RESOURCES.policies, params.query);
  const insurers = useInsurerOptions();
  const lines = useLineOptions();
  const columns = policyColumns({ showClient: true, today: todayDateOnly() });

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Carteira"
        title={
          <>
            Apólices <span className="text-forest-800">emitidas</span>
          </>
        }
        description="Contratos vigentes, vencidos, cancelados e renovados, com parcelas e documentos."
        actions={
          can('proposal', 'read') && (
            <ButtonLink href="/proposals?status=APPROVED" variant="ghost" icon="lucide:file-check">
              Propostas aprovadas
            </ButtonLink>
          )
        }
      />

      <FilterBar
        search={params.q}
        onSearch={params.setSearch}
        searchPlaceholder="Buscar por nº da apólice, cliente ou CPF/CNPJ"
        filters={[
          {
            name: 'status',
            label: 'Status',
            allLabel: 'Todos os status',
            options: POLICY_STATUS_OPTIONS,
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
        label="Apólices"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(p) => p.id}
        rowHref={(p) => `/policies/${p.id}`}
        cardTitle={(p) => (
          <span className="flex flex-col">
            <span className="font-mono">{p.policyNumber}</span>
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
              title="Nenhuma apólice encontrada"
              description="Ajuste a busca ou limpe os filtros para ver todas as apólices."
            />
          ) : (
            <EmptyState
              icon="lucide:shield-check"
              title="Nenhuma apólice ainda"
              description="Apólices nascem de propostas aprovadas, pelo botão “Gerar apólice” da proposta."
            />
          )
        }
      />
    </div>
  );
}
