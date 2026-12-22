'use client';

// Abas "Propostas" e "Apólices" da ficha do cliente: as mesmas colunas das listas, filtradas pelo
// cliente, com paginação e ordenação locais (a URL guarda só a aba).
import { useState } from 'react';
import type { PolicyListItem, ProposalListItem } from '@brokia/shared';
import { DataTable } from '@/components/data/data-table';
import { policyColumns } from '@/components/domain/policies/policy-columns';
import { proposalColumns } from '@/components/domain/proposals/proposal-columns';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { useResourceList } from '@/hooks/use-resource';
import { todayDateOnly } from '@/lib/format';
import { POLICY_STATUS_OPTIONS, PROPOSAL_STATUS_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

const proposalCols = proposalColumns({ showClient: false });

export function ClientProposalsTable({
  clientId,
  canCreate,
}: {
  clientId: string;
  /** Pode criar proposta para este cliente (papel e cliente ativo). */
  canCreate: boolean;
}) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('createdAt:desc');
  const list = useResourceList<ProposalListItem>(RESOURCES.proposals, {
    clientId,
    status: status || undefined,
    page,
    pageSize: 10,
    sort,
  });
  const newHref = `/proposals/new?clientId=${clientId}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:w-56">
          <Select
            aria-label="Filtrar por status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            options={[{ value: '', label: 'Todos os status' }, ...PROPOSAL_STATUS_OPTIONS]}
          />
        </div>
        {canCreate && (
          <ButtonLink href={newHref} variant="dark" icon="lucide:plus">
            Nova proposta
          </ButtonLink>
        )}
      </div>
      <DataTable
        label="Propostas do cliente"
        columns={proposalCols}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(p) => p.id}
        rowHref={(p) => `/proposals/${p.id}`}
        cardTitle={(p) => <span className="font-mono">{p.number}</span>}
        sort={sort}
        onSortChange={setSort}
        onPageChange={setPage}
        skeletonRows={3}
        empty={
          <EmptyState
            icon="lucide:file-pen-line"
            title={status ? 'Nenhuma proposta neste status' : 'Nenhuma proposta'}
            description="Propostas montadas para este cliente aparecem aqui."
            action={
              canCreate && !status ? (
                <ButtonLink href={newHref} variant="secondary" icon="lucide:plus">
                  Montar a primeira proposta
                </ButtonLink>
              ) : undefined
            }
          />
        }
      />
    </div>
  );
}

export function ClientPoliciesTable({ clientId }: { clientId: string }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('endDate:desc');
  const list = useResourceList<PolicyListItem>(RESOURCES.policies, {
    clientId,
    status: status || undefined,
    page,
    pageSize: 10,
    sort,
  });
  const columns = policyColumns({ showClient: false, today: todayDateOnly() });

  return (
    <div className="flex flex-col gap-4">
      <div className="w-full sm:w-56">
        <Select
          aria-label="Filtrar por status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          options={[{ value: '', label: 'Todos os status' }, ...POLICY_STATUS_OPTIONS]}
        />
      </div>
      <DataTable
        label="Apólices do cliente"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(p) => p.id}
        rowHref={(p) => `/policies/${p.id}`}
        cardTitle={(p) => <span className="font-mono">{p.policyNumber}</span>}
        sort={sort}
        onSortChange={setSort}
        onPageChange={setPage}
        skeletonRows={3}
        empty={
          <EmptyState
            icon="lucide:shield-check"
            title={status ? 'Nenhuma apólice neste status' : 'Nenhuma apólice'}
            description="As apólices nascem das propostas aprovadas deste cliente."
          />
        }
      />
    </div>
  );
}
