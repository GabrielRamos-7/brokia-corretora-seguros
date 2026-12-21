'use client';

// Lista de agentes ou de produtores (PRD, seções 8.5 e 12.3; D-89: um recurso `partners` com
// `kind`, telas separadas). Agente vê a si mesmo e os produtores dele; produtor, só a si mesmo
// (a API filtra).
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { type PartnerKind, type PartnerResponse } from '@brokia/shared';
import { DataTable, type Column } from '@/components/data/data-table';
import { FilterBar, type FilterDef } from '@/components/data/filter-bar';
import { RecordStatusBadge } from '@/components/domain/record-status';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { useListParams } from '@/hooks/use-list-params';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceList } from '@/hooks/use-resource';
import { formatPercent, formatPersonDocument } from '@/lib/format';
import { PERSON_TYPE_OPTIONS, RECORD_STATUS_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';
import { PartnerDrawer } from './partner-drawer';

export const PARTNER_ROUTES: Record<PartnerKind, string> = {
  AGENT: '/agents',
  PRODUCER: '/producers',
};

function LoginCell({ partner }: { partner: PartnerResponse }) {
  return partner.user ? (
    <span className="inline-flex items-center gap-1.5 text-forest-800">
      <Icon name="lucide:link" size={14} className="text-emerald-700" />
      {partner.user.name}
    </span>
  ) : (
    <span className="text-forest-500">Sem login</span>
  );
}

function columnsFor(kind: PartnerKind): Column<PartnerResponse>[] {
  return [
    {
      key: 'name',
      header: kind === 'AGENT' ? 'Agente' : 'Produtor',
      sortField: 'name',
      cell: (p) => p.name,
    },
    {
      key: 'document',
      header: 'CPF/CNPJ',
      cell: (p) =>
        p.document ? (
          <span className="font-mono whitespace-nowrap">
            {formatPersonDocument(p.document, p.type)}
          </span>
        ) : (
          '—'
        ),
    },
    kind === 'AGENT'
      ? {
          key: 'type',
          header: 'Tipo',
          hideBelow: 'xl' as const,
          cell: (p) => <Badge tone="forest">{p.type === 'INDIVIDUAL' ? 'PF' : 'PJ'}</Badge>,
        }
      : {
          key: 'parent',
          header: 'Agente',
          hideBelow: 'lg' as const,
          cell: (p) => p.parent?.name ?? <span className="text-forest-500">Direto</span>,
        },
    {
      key: 'share',
      header: 'Repasse',
      align: 'right',
      cell: (p) => (
        <span className="font-mono text-forest-950">{formatPercent(p.commissionSharePercent)}</span>
      ),
    },
    { key: 'user', header: 'Login', hideBelow: 'lg', cell: (p) => <LoginCell partner={p} /> },
    { key: 'status', header: 'Status', cell: (p) => <RecordStatusBadge status={p.status} /> },
  ];
}

const COPY: Record<
  PartnerKind,
  { title: React.ReactNode; description: string; empty: string; emptyHint: string; cta: string }
> = {
  AGENT: {
    title: (
      <>
        Agentes <span className="text-forest-800">parceiros</span>
      </>
    ),
    description: 'Parceiros que têm produtores e recebem parte da comissão da corretora.',
    empty: 'Nenhum agente cadastrado',
    emptyHint: 'Agentes organizam produtores e recebem repasse sobre a produção deles.',
    cta: 'Novo agente',
  },
  PRODUCER: {
    title: (
      <>
        Produtores <span className="text-forest-800">da corretora</span>
      </>
    ),
    description: 'Quem vende: diretos da corretora ou ligados a um agente.',
    empty: 'Nenhum produtor cadastrado',
    emptyHint: 'Produtores são os responsáveis pelos clientes e recebem repasse da comissão.',
    cta: 'Novo produtor',
  },
};

export function PartnersList({ kind }: { kind: PartnerKind }) {
  const router = useRouter();
  const { can } = usePermissions();
  const params = useListParams({ filters: ['status', 'type'] as const, defaultSort: 'name:asc' });
  const list = useResourceList<PartnerResponse>(RESOURCES.partners, { kind, ...params.query });
  const [creating, setCreating] = useState(false);
  const canCreate = can('partner', 'create');
  const copy = COPY[kind];
  const base = PARTNER_ROUTES[kind];

  const filters: FilterDef[] = [
    {
      name: 'status',
      label: 'Status',
      allLabel: 'Todos os status',
      options: RECORD_STATUS_OPTIONS,
      value: params.filters.status,
      onChange: (v) => params.setFilter('status', v),
    },
  ];
  if (kind === 'AGENT') {
    filters.push({
      name: 'type',
      label: 'Tipo',
      allLabel: 'Todos os tipos',
      options: PERSON_TYPE_OPTIONS,
      value: params.filters.type,
      onChange: (v) => params.setFilter('type', v),
    });
  }

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Cadastros"
        title={copy.title}
        description={copy.description}
        actions={
          canCreate && (
            <Button variant="dark" icon="lucide:plus" onClick={() => setCreating(true)}>
              {copy.cta}
            </Button>
          )
        }
      />

      <FilterBar
        search={params.q}
        onSearch={params.setSearch}
        searchPlaceholder="Buscar por nome, CPF/CNPJ ou e-mail"
        filters={filters}
        hasActiveFilters={params.hasActiveFilters}
        onClear={params.clear}
      />

      <DataTable
        label={kind === 'AGENT' ? 'Agentes' : 'Produtores'}
        columns={columnsFor(kind)}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(p) => p.id}
        rowHref={(p) => `${base}/${p.id}`}
        sort={params.sort}
        onSortChange={params.setSort}
        onPageChange={params.setPage}
        empty={
          params.hasActiveFilters ? (
            <EmptyState
              icon="lucide:search"
              title="Nada encontrado"
              description="Ajuste a busca ou limpe os filtros."
            />
          ) : (
            <EmptyState
              icon={kind === 'AGENT' ? 'lucide:briefcase' : 'lucide:user-round'}
              title={copy.empty}
              description={copy.emptyHint}
              action={
                canCreate && (
                  <Button variant="dark" icon="lucide:plus" onClick={() => setCreating(true)}>
                    {copy.cta}
                  </Button>
                )
              }
            />
          )
        }
      />

      <PartnerDrawer
        open={creating}
        onClose={() => setCreating(false)}
        kind={kind}
        onSaved={(partner) => router.push(`${base}/${partner.id}`)}
      />
    </div>
  );
}
