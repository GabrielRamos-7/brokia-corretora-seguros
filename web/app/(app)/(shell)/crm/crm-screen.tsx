'use client';

// CRM (PRD, seções 12.3 e 12.5): negociações em Kanban (padrão) ou em grade, alternadas pelo
// toggle segmentado do DS e guardadas na URL (`?view=kanban` / `?view=grid`). Busca e
// "Minhas negociações" valem nas duas visões; etapa e status só na grade (no quadro a etapa é a
// coluna e o status é o tipo dela). Agente e produtor veem só a própria carteira (a API filtra).
import type { DealListItem } from '@brokia/shared';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { DataTable } from '@/components/data/data-table';
import { FilterBar } from '@/components/data/filter-bar';
import { dealColumns } from '@/components/crm/deal-columns';
import { DealDrawer } from '@/components/crm/deal-drawer';
import { KanbanBoard } from '@/components/crm/kanban-board';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { boardKey, useBoard, usePipeline } from '@/hooks/use-crm';
import { useListParams } from '@/hooks/use-list-params';
import { useMeData } from '@/hooks/use-me';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceList } from '@/hooks/use-resource';
import { errorMessage } from '@/lib/api-error';
import { DEAL_STATUS_OPTIONS } from '@/lib/options';
import { RESOURCES } from '@/lib/query-client';

type View = 'kanban' | 'grid';

function BoardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando o quadro" className="flex gap-4 overflow-hidden">
      {Array.from({ length: 4 }, (_, column) => (
        <div key={column} className="flex w-[85vw] max-w-80 shrink-0 flex-col gap-3 sm:w-72">
          <Skeleton className="h-20 rounded-tile" />
          {Array.from({ length: 3 - (column % 2) }, (_, card) => (
            <Skeleton key={card} className="h-32 rounded-tile" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CrmScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const me = useMeData();
  const { can } = usePermissions();
  const view: View = searchParams.get('view') === 'grid' ? 'grid' : 'kanban';
  const params = useListParams({
    filters: ['stageId', 'status', 'ownerUserId'] as const,
    defaultSort: 'updatedAt:desc',
  });
  const [creating, setCreating] = useState(false);

  const pipeline = usePipeline();
  const stages = pipeline.data?.stages ?? [];

  const boardParams: Record<string, string> = {};
  if (params.q.trim()) boardParams.q = params.q.trim();
  if (params.filters.ownerUserId) boardParams.ownerUserId = params.filters.ownerUserId;
  const board = useBoard(boardParams, { enabled: view === 'kanban' });
  const list = useResourceList<DealListItem>(RESOURCES.deals, params.query, {
    enabled: view === 'grid',
  });

  const setView = (next: View) => {
    const qs = new URLSearchParams(searchParams.toString());
    qs.set('view', next);
    qs.delete('page');
    if (next === 'kanban') {
      // No quadro a etapa é a coluna e o status é o tipo dela.
      qs.delete('stageId');
      qs.delete('status');
      qs.delete('sort');
    }
    router.replace(`${pathname}?${qs.toString()}`, { scroll: false });
  };

  const gridHref = (stageId: string) => {
    const qs = new URLSearchParams({ view: 'grid', stageId });
    if (params.q) qs.set('q', params.q);
    if (params.filters.ownerUserId) qs.set('ownerUserId', params.filters.ownerUserId);
    return `${pathname}?${qs.toString()}`;
  };

  const ownerFilter = {
    name: 'ownerUserId',
    label: 'Responsável',
    allLabel: 'Todas',
    options: [{ value: me.user.id, label: 'Só as minhas' }],
    value: params.filters.ownerUserId,
    onChange: (v: string) => params.setFilter('ownerUserId', v),
  };
  const gridFilters = [
    {
      name: 'stageId',
      label: 'Etapa',
      allLabel: 'Todas as etapas',
      options: stages.map((stage) => ({ value: stage.id, label: stage.name })),
      value: params.filters.stageId,
      onChange: (v: string) => params.setFilter('stageId', v),
    },
    {
      name: 'status',
      label: 'Status',
      allLabel: 'Todos os status',
      options: DEAL_STATUS_OPTIONS,
      value: params.filters.status,
      onChange: (v: string) => params.setFilter('status', v),
    },
    ownerFilter,
  ];
  const hasBoardFilters = !!params.q || !!params.filters.ownerUserId;
  const canCreate = can('deal', 'create');

  const createButton = canCreate && (
    <Button variant="dark" icon="lucide:plus" onClick={() => setCreating(true)}>
      Nova negociação
    </Button>
  );

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Comercial"
        title={
          <>
            Negociações <span className="text-forest-800">no funil</span>
          </>
        }
        description="Arraste os cards entre as etapas; ganho e perda fecham a negociação."
        actions={createButton}
      />

      <FilterBar
        search={params.q}
        onSearch={params.setSearch}
        searchPlaceholder="Buscar por título, cliente ou lead"
        filters={view === 'grid' ? gridFilters : [ownerFilter]}
        hasActiveFilters={view === 'grid' ? params.hasActiveFilters : hasBoardFilters}
        onClear={params.clear}
        trailing={
          <Segmented<View>
            label="Visualização"
            value={view}
            onChange={setView}
            options={[
              { value: 'kanban', label: 'Kanban' },
              { value: 'grid', label: 'Grade' },
            ]}
          />
        }
      />

      {view === 'kanban' ? (
        board.isPending ? (
          <BoardSkeleton />
        ) : board.isError ? (
          <div className="rounded-panel border border-forest-900/5 bg-white shadow-card">
            <EmptyState
              icon="lucide:circle-alert"
              title="Não foi possível carregar o quadro"
              description={errorMessage(board.error)}
              action={
                <Button
                  variant="secondary"
                  icon="lucide:refresh-cw"
                  onClick={() => board.refetch()}
                >
                  Tentar de novo
                </Button>
              }
            />
          </div>
        ) : (
          <div className="relative">
            {board.isFetching && (
              <div
                aria-hidden
                className="absolute inset-x-0 -top-3 h-0.5 animate-shimmer bg-linear-to-r from-transparent via-emerald-400 to-transparent"
              />
            )}
            <KanbanBoard board={board.data} queryKey={boardKey(boardParams)} gridHref={gridHref} />
          </div>
        )
      ) : (
        <DataTable
          label="Negociações"
          columns={dealColumns}
          page={list.data}
          loading={list.isFetching}
          error={list.error}
          onRetry={() => list.refetch()}
          getRowId={(d) => d.id}
          rowHref={(d) => `/crm/deals/${d.id}`}
          sort={params.sort}
          onSortChange={params.setSort}
          onPageChange={params.setPage}
          empty={
            params.hasActiveFilters ? (
              <EmptyState
                icon="lucide:search"
                title="Nenhuma negociação encontrada"
                description="Ajuste a busca ou limpe os filtros para ver todas as negociações."
              />
            ) : (
              <EmptyState
                icon="lucide:kanban"
                title="Nenhuma negociação ainda"
                description="Registre a primeira oportunidade com um cliente ou com um lead."
                action={createButton}
              />
            )
          }
        />
      )}

      <DealDrawer open={creating} onClose={() => setCreating(false)} stages={stages} />
    </div>
  );
}
