'use client';

// Abas de pós-venda: "Endossos" e "Sinistros" da apólice e "Sinistros" do cliente. As mesmas
// colunas das listas, filtradas pelo registro, com paginação, status e ordenação locais (a URL
// guarda só a aba).
import { useState, type ReactNode } from 'react';
import type { ClaimListItem, EndorsementResponse } from '@brokia/shared';
import { DataTable } from '@/components/data/data-table';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Select, type SelectOption } from '@/components/ui/select';
import { useResourceList } from '@/hooks/use-resource';
import { CLAIM_STATUS_OPTIONS, ENDORSEMENT_STATUS_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';
import { claimColumns } from './claim-columns';
import { endorsementColumns } from './endorsement-columns';

const endorsementCols = endorsementColumns({ showPolicy: false });
const policyClaimCols = claimColumns({ showClient: false, showPolicy: false });
const clientClaimCols = claimColumns({ showClient: false, showPolicy: true });

function Toolbar({
  status,
  onStatus,
  options,
  action,
}: {
  status: string;
  onStatus: (value: string) => void;
  options: SelectOption[];
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="w-full sm:w-56">
        <Select
          aria-label="Filtrar por status"
          value={status}
          onChange={(event) => onStatus(event.target.value)}
          options={[{ value: '', label: 'Todos os status' }, ...options]}
        />
      </div>
      {action}
    </div>
  );
}

export function PolicyEndorsementsTable({
  policyId,
  canCreate,
}: {
  policyId: string;
  /** Pode criar endosso (papel e apólice vigente). */
  canCreate: boolean;
}) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const list = useResourceList<EndorsementResponse>(RESOURCES.endorsements, {
    policyId,
    status: status || undefined,
    page,
    pageSize: 10,
  });
  const newHref = `/endorsements/new?policyId=${policyId}`;

  return (
    <div className="flex flex-col gap-4">
      <Toolbar
        status={status}
        onStatus={(value) => {
          setStatus(value);
          setPage(1);
        }}
        options={ENDORSEMENT_STATUS_OPTIONS}
        action={
          canCreate && (
            <ButtonLink href={newHref} variant="dark" icon="lucide:plus">
              Novo endosso
            </ButtonLink>
          )
        }
      />
      <DataTable
        label="Endossos da apólice"
        columns={endorsementCols}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(e) => e.id}
        rowHref={(e) => `/endorsements/${e.id}`}
        cardTitle={(e) => (
          <span>
            Endosso nº <span className="font-mono">{e.number}</span>
          </span>
        )}
        onPageChange={setPage}
        skeletonRows={3}
        empty={
          <EmptyState
            icon="lucide:file-text"
            title={status ? 'Nenhum endosso neste status' : 'Nenhum endosso'}
            description="Alterações cadastrais, de itens, de coberturas e de prêmio durante a vigência."
            action={
              canCreate && !status ? (
                <ButtonLink href={newHref} variant="secondary" icon="lucide:plus">
                  Registrar o primeiro endosso
                </ButtonLink>
              ) : undefined
            }
          />
        }
      />
    </div>
  );
}

function ClaimsTable({
  label,
  filter,
  columns,
  newHref,
  emptyDescription,
}: {
  label: string;
  filter: { policyId: string } | { clientId: string };
  columns: typeof policyClaimCols;
  /** Abrir sinistro (quando a pessoa pode). */
  newHref?: string;
  emptyDescription: string;
}) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('occurrenceDate:desc');
  const list = useResourceList<ClaimListItem>(RESOURCES.claims, {
    ...filter,
    status: status || undefined,
    page,
    pageSize: 10,
    sort,
  });

  return (
    <div className="flex flex-col gap-4">
      <Toolbar
        status={status}
        onStatus={(value) => {
          setStatus(value);
          setPage(1);
        }}
        options={CLAIM_STATUS_OPTIONS}
        action={
          newHref && (
            <ButtonLink href={newHref} variant="dark" icon="lucide:siren">
              Abrir sinistro
            </ButtonLink>
          )
        }
      />
      <DataTable
        label={label}
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(c) => c.id}
        rowHref={(c) => `/claims/${c.id}`}
        cardTitle={(c) => <span className="font-mono">{c.number}</span>}
        sort={sort}
        onSortChange={setSort}
        onPageChange={setPage}
        skeletonRows={3}
        empty={
          <EmptyState
            icon="lucide:siren"
            title={status ? 'Nenhum sinistro neste status' : 'Nenhum sinistro'}
            description={emptyDescription}
          />
        }
      />
    </div>
  );
}

export function PolicyClaimsTable({
  policyId,
  canCreate,
}: {
  policyId: string;
  canCreate: boolean;
}) {
  return (
    <ClaimsTable
      label="Sinistros da apólice"
      filter={{ policyId }}
      columns={policyClaimCols}
      newHref={canCreate ? `/claims/new?policyId=${policyId}` : undefined}
      emptyDescription="Ocorrências com os itens desta apólice aparecem aqui."
    />
  );
}

export function ClientClaimsTable({ clientId }: { clientId: string }) {
  return (
    <ClaimsTable
      label="Sinistros do cliente"
      filter={{ clientId }}
      columns={clientClaimCols}
      emptyDescription="Sinistros abertos nas apólices deste cliente aparecem aqui."
    />
  );
}
