'use client';

// Fila de renovações (PRD, seções 8.11, 9.12 e 12.3): ordenada pelo vencimento, com contadores por
// status ("Stat pills" do DS, em painel escuro), filtros de status, janela de vencimento e "só as
// minhas", e a atribuição do responsável na própria linha. Os contadores são o `total` da API para
// cada status; nenhuma conta é feita aqui. Agente e produtor veem só a própria carteira.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { RenewalResponse, RenewalStatus } from '@brokia/shared';
import { DataTable, RowAction, type Column } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import {
  AssignRenewalDialog,
  DueChip,
  isOpenRenewal,
} from '@/components/domain/post-sale/renewal-dialogs';
import { RenewalStatusBadge } from '@/components/domain/status-badge';
import { PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { useMeData } from '@/hooks/use-me';
import { useListParams } from '@/hooks/use-list-params';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceList } from '@/hooks/use-resource';
import { api, type Paginated } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { addDaysDateOnly, formatDateOnly, todayDateOnly } from '@/lib/format';
import { RENEWAL_STATUS_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

const DUE_OPTIONS = [
  { value: 'overdue', label: 'Vencidas' },
  { value: '7', label: 'Próximos 7 dias' },
  { value: '30', label: 'Próximos 30 dias' },
  { value: '60', label: 'Próximos 60 dias' },
];

const PILLS: RenewalStatus[] = ['PENDING', 'IN_PROGRESS', 'RENEWED', 'LOST'];
const PILL_LABELS: Partial<Record<RenewalStatus, string>> = {
  PENDING: 'Pendentes',
  IN_PROGRESS: 'Em andamento',
  RENEWED: 'Renovadas',
  LOST: 'Perdidas',
};

/** Janela de vencimento → `dueDateFrom`/`dueDateTo` (datas de calendário de São Paulo). */
function dueRange(due: string, today: string): { dueDateFrom?: string; dueDateTo?: string } {
  if (due === 'overdue') return { dueDateTo: addDaysDateOnly(today, -1) };
  const days = Number(due);
  return days > 0 ? { dueDateFrom: today, dueDateTo: addDaysDateOnly(today, days) } : {};
}

function StatPills({
  active,
  onSelect,
}: {
  active: string;
  onSelect: (status: RenewalStatus | '') => void;
}) {
  // Um total por status (pageSize 1): a API conta, a tela só mostra.
  const counts = useQuery({
    queryKey: [RESOURCES.renewals, 'status-counts'],
    queryFn: async ({ signal }) => {
      const pages = await Promise.all(
        PILLS.map((status) =>
          api<Paginated<RenewalResponse>>('/renewals', {
            query: { status, page: 1, pageSize: 1 },
            signal,
          }),
        ),
      );
      return Object.fromEntries(PILLS.map((s, i) => [s, pages[i]?.meta.total ?? 0])) as Record<
        RenewalStatus,
        number
      >;
    },
  });

  return (
    <div className="relative mb-6 overflow-hidden rounded-panel bg-forest-950 p-5 md:p-6">
      <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 right-10 size-64 rounded-full bg-emerald-500/15 blur-[90px]"
      />
      <div className="relative grid grid-cols-2 gap-3 lg:grid-cols-4">
        {PILLS.map((status) => {
          const selected = active === status;
          return (
            <button
              key={status}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(selected ? '' : status)}
              className={cn(
                'group/pill flex items-center justify-between gap-4 rounded-lg border px-4 py-3 text-left text-xs font-medium text-white shadow-lg backdrop-blur-md transition-all duration-500 hover:scale-[1.02] focus-visible:ring-4 focus-visible:ring-emerald-500/30 focus-visible:outline-none',
                selected
                  ? 'border-emerald-400/40 bg-forest-900/90'
                  : 'border-white/10 bg-forest-950/90',
              )}
            >
              <span className="text-emerald-200/80">{PILL_LABELS[status]}</span>
              <span
                className={cn(
                  'font-mono text-lg tracking-wider transition-colors group-hover/pill:text-emerald-400',
                  selected && 'text-emerald-400',
                )}
              >
                {counts.data ? counts.data[status] : '—'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function RenewalsQueue() {
  const me = useMeData();
  const { can } = usePermissions();
  const params = useListParams({
    filters: ['status', 'due', 'mine'] as const,
    defaultSort: 'dueDate:asc',
  });
  const [assigning, setAssigning] = useState<RenewalResponse | null>(null);
  const today = todayDateOnly();
  const canAssign = can('renewal', 'assign');

  const { due, mine, ...rest } = params.query;
  const query = {
    ...rest,
    ...dueRange(String(due ?? ''), today),
    ...(mine === '1' ? { assignedToUserId: me.user.id } : {}),
  };
  const list = useResourceList<RenewalResponse>(RESOURCES.renewals, query);

  const columns: Column<RenewalResponse>[] = [
    {
      key: 'dueDate',
      header: 'Vencimento',
      sortField: 'dueDate',
      cell: (r) => (
        <span className="flex flex-col items-start gap-1">
          <span className="font-mono whitespace-nowrap">{formatDateOnly(r.dueDate)}</span>
          <DueChip renewal={r} />
        </span>
      ),
    },
    {
      key: 'policy',
      header: 'Apólice · cliente',
      cell: (r) => (
        <span className="flex flex-col">
          <span className="font-mono whitespace-nowrap">{r.previousPolicy.policyNumber}</span>
          <span className="text-xs text-forest-600">{r.previousPolicy.client.name}</span>
        </span>
      ),
    },
    {
      key: 'insurer',
      header: 'Seguradora · ramo',
      hideBelow: 'xl',
      cell: (r) => (
        <span className="flex flex-col">
          <span className="text-forest-800">{r.previousPolicy.insurer.name}</span>
          <span className="text-xs text-forest-600">{r.previousPolicy.line.name}</span>
        </span>
      ),
    },
    {
      key: 'assignedTo',
      header: 'Responsável',
      hideBelow: 'lg',
      cell: (r) =>
        r.assignedTo ? (
          <span className="text-forest-800">
            {r.assignedTo.id === me.user.id ? 'Você' : r.assignedTo.name}
          </span>
        ) : (
          <span className="text-forest-500">Sem responsável</span>
        ),
    },
    { key: 'status', header: 'Status', cell: (r) => <RenewalStatusBadge status={r.status} /> },
  ];

  const filtered = params.hasActiveFilters;

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Pós-venda"
        title={
          <>
            Renovações <span className="text-forest-800">por vencimento</span>
          </>
        }
        description="Apólices vigentes que vencem nos próximos 60 dias entram na fila sozinhas, todos os dias."
      />

      <StatPills active={params.filters.status} onSelect={(s) => params.setFilter('status', s)} />

      <FilterBar
        filters={[
          {
            name: 'status',
            label: 'Status',
            allLabel: 'Todos os status',
            options: RENEWAL_STATUS_OPTIONS,
            value: params.filters.status,
            onChange: (v) => params.setFilter('status', v),
          },
          {
            name: 'due',
            label: 'Vencimento',
            allLabel: 'Qualquer vencimento',
            options: DUE_OPTIONS,
            value: params.filters.due,
            onChange: (v) => params.setFilter('due', v),
          },
          {
            name: 'mine',
            label: 'Responsável',
            allLabel: 'Qualquer responsável',
            options: [{ value: '1', label: 'Só as minhas' }],
            value: params.filters.mine,
            onChange: (v) => params.setFilter('mine', v),
          },
        ]}
        hasActiveFilters={filtered}
        onClear={params.clear}
      />

      <DataTable
        label="Renovações"
        columns={columns}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(r) => r.id}
        rowHref={(r) => `/renewals/${r.id}`}
        cardTitle={(r) => (
          <span className="flex flex-col">
            <span className="font-mono">{r.previousPolicy.policyNumber}</span>
            <span className="text-xs font-normal text-forest-600">
              {r.previousPolicy.client.name}
            </span>
          </span>
        )}
        rowActions={
          canAssign
            ? (r) =>
                isOpenRenewal(r) ? (
                  <RowAction
                    icon="lucide:user-check"
                    label={`Atribuir a renovação da apólice ${r.previousPolicy.policyNumber}`}
                    onClick={() => setAssigning(r)}
                  />
                ) : null
            : undefined
        }
        sort={params.sort}
        onSortChange={params.setSort}
        onPageChange={params.setPage}
        empty={
          filtered ? (
            <EmptyState
              icon="lucide:search"
              title="Nenhuma renovação encontrada"
              description="Ajuste os filtros ou limpe-os para ver a fila inteira."
            />
          ) : (
            <EmptyState
              icon="lucide:repeat"
              title="Nenhuma renovação na fila"
              description="Quando uma apólice vigente estiver a 60 dias do fim, a renovação aparece aqui. Você também pode criá-la na apólice."
            />
          )
        }
      />

      {assigning && <AssignRenewalDialog renewal={assigning} onClose={() => setAssigning(null)} />}
    </div>
  );
}
