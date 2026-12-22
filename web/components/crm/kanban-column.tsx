'use client';

// Coluna do quadro (PRD, seção 12.5): cabeçalho com a cor da etapa, a contagem e a soma do prêmio
// previsto (valores da API), os cards arrastáveis e o aviso dos cards além do limite da coluna.
// A coluna inteira é área de soltura (`column:<id>`), para receber cards mesmo vazia.
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { KeyboardEvent } from 'react';
import type { DealCard as DealCardData, StageResponse } from '@brokia/shared';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import { DealCard } from './deal-card';
import { StageDot, stageBarClass } from './stage';

export const COLUMN_PREFIX = 'column:';
export const columnId = (stageId: string) => `${COLUMN_PREFIX}${stageId}`;

function SortableDealCard({
  deal,
  today,
  picked,
  onCardKey,
}: {
  deal: DealCardData;
  today: string;
  picked: boolean;
  onCardKey: (dealId: string, event: KeyboardEvent<HTMLElement>) => void;
}) {
  const router = useRouter();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: deal.id,
    data: { type: 'deal' },
  });
  const style = {
    transform: transform
      ? `translate3d(${Math.round(transform.x)}px, ${Math.round(transform.y)}px, 0)`
      : undefined,
    transition,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      role="button"
      aria-roledescription="card arrastável"
      aria-label={deal.title}
      aria-pressed={picked}
      data-deal-id={deal.id}
      onKeyDown={(event) => {
        // Enter abre a negociação; Espaço, setas e Esc ficam com o teclado do quadro.
        if (event.key === 'Enter' && !picked) {
          event.preventDefault();
          router.push(`/crm/deals/${deal.id}`);
          return;
        }
        onCardKey(deal.id, event);
      }}
      onClick={(event) => {
        // O título já é link; o resto do card leva ao mesmo lugar.
        if ((event.target as Element).closest('a')) return;
        router.push(`/crm/deals/${deal.id}`);
      }}
      className={cn(
        'group/card cursor-grab touch-manipulation rounded-tile outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/25 active:cursor-grabbing',
        isDragging && 'opacity-40',
        picked && 'ring-4 ring-emerald-500/40',
      )}
    >
      <DealCard deal={deal} today={today} />
    </li>
  );
}

export interface KanbanColumnProps {
  stage: StageResponse;
  deals: DealCardData[];
  total: number;
  totalExpectedPremium: string;
  today: string;
  /** O card arrastado está sobre esta coluna. */
  highlighted: boolean;
  /** Link da grade filtrada por esta etapa (cards além do limite). */
  moreHref: string;
  /** Card pego pelo teclado. */
  pickedId: string | null;
  onCardKey: (dealId: string, event: KeyboardEvent<HTMLElement>) => void;
}

export function KanbanColumn({
  stage,
  deals,
  total,
  totalExpectedPremium,
  today,
  highlighted,
  moreHref,
  pickedId,
  onCardKey,
}: KanbanColumnProps) {
  const { setNodeRef } = useDroppable({ id: columnId(stage.id), data: { type: 'column' } });
  const hidden = total - deals.length;

  return (
    <section
      aria-label={`Etapa ${stage.name}`}
      className="flex h-full min-h-0 w-[85vw] max-w-80 shrink-0 snap-start flex-col sm:w-72 xl:w-80"
    >
      <header
        className={cn(
          'relative mb-3 shrink-0 overflow-hidden rounded-tile border border-forest-900/5 bg-white px-4 pt-4 pb-3 shadow-card',
          'before:absolute before:inset-x-0 before:top-0 before:h-1',
          stageBarClass(stage.color),
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold tracking-tight text-forest-950">
            <StageDot color={stage.color} />
            <span className="truncate">{stage.name}</span>
          </h2>
          <span className="rounded-md bg-forest-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-forest-800">
            {total}
            <span className="sr-only"> negociação(ões)</span>
          </span>
        </div>
        <p className="mt-1 font-mono text-xs text-forest-600">
          {formatMoney(totalExpectedPremium)}
          <span className="sr-only"> em prêmio previsto</span>
        </p>
      </header>

      <SortableContext
        id={stage.id}
        items={deals.map((d) => d.id)}
        strategy={verticalListSortingStrategy}
      >
        <ul
          ref={setNodeRef}
          aria-label={`Negociações em ${stage.name}`}
          className={cn(
            // Ocupa a altura toda da coluna e rola por dentro: o vazio abaixo dos cards também
            // recebe o card solto.
            'flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain rounded-panel border-2 border-dashed p-2 transition-colors duration-200 [scrollbar-width:thin]',
            highlighted
              ? 'border-emerald-500/30 bg-emerald-50/60'
              : 'border-transparent bg-forest-100/60',
          )}
        >
          {deals.map((deal) => (
            <SortableDealCard
              key={deal.id}
              deal={deal}
              today={today}
              picked={pickedId === deal.id}
              onCardKey={onCardKey}
            />
          ))}
          {deals.length === 0 && (
            <li className="flex flex-1 items-center justify-center px-4 py-8 text-center text-xs text-forest-500">
              Arraste um card para cá
            </li>
          )}
        </ul>
      </SortableContext>

      {hidden > 0 && (
        <Link
          href={moreHref}
          className="mt-2 shrink-0 rounded-xl px-3 py-2 text-center text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50"
        >
          + {hidden} {hidden === 1 ? 'negociação' : 'negociações'} na grade
        </Link>
      )}
    </section>
  );
}
