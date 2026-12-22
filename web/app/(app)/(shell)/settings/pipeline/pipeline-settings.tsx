'use client';

// Etapas do funil do CRM (PRD, seções 8.13 e 12.3; owner, admin e manager): nome, cor da paleta,
// ordem por arraste (alça com teclado: Espaço pega, setas movem, Espaço solta) e exclusão com
// destino das negociações. A nova ordem aparece na hora e volta se a API recusar.
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  MAX_PIPELINE_STAGES,
  STAGE_KIND_LABELS,
  type PipelineResponse,
  type StageResponse,
} from '@brokia/shared';
import { StageDot } from '@/components/crm/stage';
import { RowAction } from '@/components/data/data-table';
import { NoAccess } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { pipelineKey, usePipeline } from '@/hooks/use-crm';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { cn } from '@/lib/cn';
import { RESOURCES } from '@/lib/query-client';
import { DeleteStageDialog, StageDialog } from './stage-dialogs';

function deleteBlock(stage: StageResponse, stages: StageResponse[]): string | null {
  if (stage.kind !== 'OPEN') return 'As etapas de ganho e de perda não podem ser excluídas.';
  if (stages.filter((s) => s.kind === 'OPEN').length === 1) {
    return 'O funil precisa de ao menos uma etapa aberta.';
  }
  return null;
}

function StageRow({
  stage,
  index,
  total,
  stages,
  canEdit,
  canDelete,
  canReorder,
  onEdit,
  onDelete,
}: {
  stage: StageResponse;
  index: number;
  total: number;
  stages: StageResponse[];
  canEdit: boolean;
  canDelete: boolean;
  canReorder: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: stage.id, disabled: !canReorder });
  const blocked = deleteBlock(stage, stages);

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined,
        transition,
      }}
      className={cn(
        'relative flex items-center gap-3 rounded-tile border bg-white px-3 py-3 sm:gap-4 sm:px-4',
        isDragging
          ? 'z-10 border-emerald-500/30 shadow-2xl shadow-forest-900/15'
          : 'border-forest-900/5',
      )}
    >
      {canReorder && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-roledescription="etapa arrastável"
          aria-label={`Mover ${stage.name} (posição ${index + 1} de ${total})`}
          className="flex size-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-xl text-forest-400 transition-colors hover:bg-forest-100 hover:text-forest-900 focus-visible:ring-4 focus-visible:ring-emerald-500/25 focus-visible:outline-none active:cursor-grabbing"
        >
          <Icon name="lucide:grip-vertical" size={18} />
        </button>
      )}
      <span className="w-5 shrink-0 text-right font-mono text-xs text-forest-500">{index + 1}</span>
      <StageDot color={stage.color} className="size-3" />
      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
        <span className="truncate font-medium text-forest-950">{stage.name}</span>
        {stage.kind !== 'OPEN' && (
          <Badge
            tone={stage.kind === 'WON' ? 'emerald' : 'danger'}
            className="self-start sm:self-auto"
          >
            {STAGE_KIND_LABELS[stage.kind]}
          </Badge>
        )}
      </div>
      <span className="hidden shrink-0 font-mono text-xs text-forest-600 sm:block">
        {stage.dealsCount} {stage.dealsCount === 1 ? 'negociação' : 'negociações'}
      </span>
      <div className="flex shrink-0 items-center gap-1">
        {canEdit && (
          <RowAction icon="lucide:pencil" label={`Editar ${stage.name}`} onClick={onEdit} />
        )}
        {canDelete &&
          (blocked ? (
            <span
              title={blocked}
              className="flex size-9 cursor-not-allowed items-center justify-center rounded-xl text-forest-300"
            >
              <Icon name="lucide:trash-2" size={18} label={blocked} />
            </span>
          ) : (
            <RowAction
              icon="lucide:trash-2"
              label={`Excluir ${stage.name}`}
              onClick={onDelete}
              danger
            />
          ))}
      </div>
    </li>
  );
}

export function PipelineSettings() {
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const allowed = can('pipeline', 'update') || can('pipeline', 'create');
  const pipeline = usePipeline({ enabled: allowed });
  const [dialog, setDialog] = useState<
    { kind: 'create' } | { kind: 'edit' | 'delete'; stage: StageResponse } | null
  >(null);

  const reorder = useMutation<
    StageResponse[],
    Error,
    string[],
    { previous: PipelineResponse | undefined }
  >({
    mutationFn: (stageIds) =>
      api<StageResponse[]>('/crm/stages/reorder', { method: 'PATCH', body: { stageIds } }),
    onMutate: async (stageIds) => {
      await queryClient.cancelQueries({ queryKey: pipelineKey });
      const previous = queryClient.getQueryData<PipelineResponse>(pipelineKey);
      if (previous) {
        const byId = new Map(previous.stages.map((s) => [s.id, s]));
        queryClient.setQueryData<PipelineResponse>(pipelineKey, {
          stages: stageIds.map((id, position) => ({ ...byId.get(id)!, position })),
        });
      }
      return { previous };
    },
    onError: (error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(pipelineKey, context.previous);
      toast.error({ title: 'Não foi possível reordenar.', description: errorMessage(error) });
    },
    onSuccess: () => toast.success('Ordem das etapas salva.'),
    onSettled: () =>
      Promise.all(
        [RESOURCES.pipeline, RESOURCES.board].map((name) =>
          queryClient.invalidateQueries({ queryKey: [name] }),
        ),
      ),
  });

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  if (!allowed) return <NoAccess />;

  const stages = pipeline.data?.stages ?? [];
  const nameOf = (id: unknown) => stages.find((s) => s.id === id)?.name ?? '';
  const positionOf = (id: unknown) => stages.findIndex((s) => s.id === id) + 1;
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Etapa ${nameOf(active.id)} pega, na posição ${positionOf(active.id)} de ${stages.length}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `Etapa ${nameOf(active.id)} sobre a posição ${positionOf(over.id)} de ${stages.length}.`
        : `Etapa ${nameOf(active.id)} fora da lista.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `Etapa ${nameOf(active.id)} solta na posição ${positionOf(over.id)} de ${stages.length}.`
        : `Etapa ${nameOf(active.id)} solta fora da lista; a ordem não mudou.`,
    onDragCancel: ({ active }) =>
      `Movimento cancelado. A etapa ${nameOf(active.id)} voltou ao lugar.`,
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = stages.findIndex((s) => s.id === active.id);
    const to = stages.findIndex((s) => s.id === over.id);
    if (from < 0 || to < 0) return;
    reorder.mutate(arrayMove(stages, from, to).map((s) => s.id));
  };

  const canCreate = can('pipeline', 'create');
  const atLimit = stages.length >= MAX_PIPELINE_STAGES;

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Configurações"
        title={
          <>
            Etapas <span className="text-forest-800">do funil</span>
          </>
        }
        description="As colunas do quadro do CRM, na ordem em que aparecem. Arraste pela alça para reordenar."
        actions={
          canCreate && (
            <Button
              variant="dark"
              icon="lucide:plus"
              onClick={() => setDialog({ kind: 'create' })}
              disabled={atLimit || pipeline.isPending}
              title={
                atLimit ? `O funil pode ter no máximo ${MAX_PIPELINE_STAGES} etapas.` : undefined
              }
            >
              Nova etapa
            </Button>
          )
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card>
          <CardHeader
            title="Etapas"
            description={`${stages.length} de ${MAX_PIPELINE_STAGES} etapas.`}
          />
          {pipeline.isPending ? (
            <div aria-busy="true" aria-label="Carregando" className="flex flex-col gap-2">
              {Array.from({ length: 7 }, (_, i) => (
                <Skeleton key={i} className="h-15 rounded-tile" />
              ))}
            </div>
          ) : pipeline.isError ? (
            <EmptyState
              icon="lucide:circle-alert"
              title="Não foi possível carregar as etapas"
              description={errorMessage(pipeline.error)}
              action={
                <Button
                  variant="secondary"
                  icon="lucide:refresh-cw"
                  onClick={() => pipeline.refetch()}
                >
                  Tentar de novo
                </Button>
              }
            />
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
              accessibility={{
                announcements,
                screenReaderInstructions: {
                  draggable:
                    'Para mover a etapa, pressione Espaço. Use as setas para cima e para baixo, Espaço para soltar e Esc para cancelar.',
                },
              }}
            >
              <SortableContext
                items={stages.map((s) => s.id)}
                strategy={verticalListSortingStrategy}
              >
                <ol className="flex flex-col gap-2" aria-label="Etapas do funil, em ordem">
                  {stages.map((stage, index) => (
                    <StageRow
                      key={stage.id}
                      stage={stage}
                      index={index}
                      total={stages.length}
                      stages={stages}
                      canEdit={can('pipeline', 'update')}
                      canDelete={can('pipeline', 'delete')}
                      canReorder={can('pipeline', 'reorder') && !reorder.isPending}
                      onEdit={() => setDialog({ kind: 'edit', stage })}
                      onDelete={() => setDialog({ kind: 'delete', stage })}
                    />
                  ))}
                </ol>
              </SortableContext>
            </DndContext>
          )}
        </Card>

        <Card padding="sm" className="lg:sticky lg:top-24">
          <h2 className="mb-3 font-display text-lg font-normal tracking-tight text-forest-950">
            Como as etapas funcionam
          </h2>
          <ul className="flex flex-col gap-3 text-sm leading-relaxed text-forest-700">
            <li>
              <b className="font-medium text-forest-950">Abertas</b> são o caminho da negociação. O
              funil precisa de ao menos uma.
            </li>
            <li>
              <b className="font-medium text-forest-950">Ganho</b> e{' '}
              <b className="font-medium text-forest-950">Perdido</b> encerram a negociação; mudam de
              nome e de cor, mas não saem do funil.
            </li>
            <li>
              Ao excluir uma etapa com negociações, você escolhe a etapa aberta que vai recebê-las.
              Nenhuma negociação é perdida.
            </li>
          </ul>
        </Card>
      </div>

      {dialog?.kind === 'create' && <StageDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && (
        <StageDialog key={dialog.stage.id} stage={dialog.stage} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteStageDialog
          key={dialog.stage.id}
          stage={dialog.stage}
          stages={stages}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
