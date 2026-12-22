'use client';

// Quadro Kanban do CRM (PRD, seções 8.13 e 12.5): arrastar entre e dentro das colunas com mouse,
// toque (segurar ~¼ s, para não brigar com a rolagem) e teclado (Espaço pega e solta, setas movem,
// Esc cancela, Enter abre o card; ver board-keyboard.ts). Durante o arraste a ordem vive em
// `overlay`; ao soltar, o
// mover otimista (useMoveDeal) assume o cache e `overlay` some. A posição é calculada pela API a
// partir do card de cima (`previousDealId`). Soltar em "Perdido" pede o motivo (opcional) antes.
import {
  closestCorners,
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import type { QueryKey } from '@tanstack/react-query';
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import type { BoardResponse, DealCard as DealCardData } from '@brokia/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { useMoveDeal } from '@/hooks/use-crm';
import { todayDateOnly } from '@/lib/format';
import { findPlace, KEY_DIRECTIONS, stepCard } from './board-keyboard';
import { DealCard } from './deal-card';
import { COLUMN_PREFIX, KanbanColumn } from './kanban-column';

type Columns = Record<string, DealCardData[]>;

interface PendingLost {
  dealId: string;
  stageId: string;
  previousDealId: string | null;
  title: string;
  stageName: string;
}

const MAX_LOST_REASON = 500;

/** Altura mínima do quadro (telas baixas ou cabeçalho alto: a página rola). */
const MIN_BOARD_HEIGHT = 420;
/** Folga entre o fim do quadro e a borda inferior da janela. */
const BOARD_BOTTOM_GAP = 24;

const noopSubscribe = () => () => {};

/**
 * Altura do quadro = do topo dele até o fim da janela: as colunas ocupam a tela toda, cada uma
 * rola por dentro e o espaço livre abaixo dos cards mostra onde dá para soltar. Medido pelo topo
 * no documento, então não muda com a rolagem da página.
 */
function useBoardHeight(ref: RefObject<HTMLElement | null>) {
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => {
      const top = node.getBoundingClientRect().top + window.scrollY;
      const next = Math.max(MIN_BOARD_HEIGHT, window.innerHeight - top - BOARD_BOTTOM_GAP);
      setHeight((current) =>
        current !== null && Math.abs(current - next) < 2 ? current : Math.round(next),
      );
    };
    update();
    // O topo muda quando o que está acima cresce (ex.: filtros quebrando linha).
    const observer = new ResizeObserver(update);
    if (node.parentElement)
      observer.observe(node.parentElement.parentElement ?? node.parentElement);
    window.addEventListener('resize', update);
    // A animação de entrada da página desloca o topo por alguns quadros.
    window.addEventListener('animationend', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('animationend', update);
    };
  }, [ref]);
  return height;
}

function columnsOf(board: BoardResponse): Columns {
  return Object.fromEntries(board.stages.map((column) => [column.stage.id, column.deals]));
}

export interface KanbanBoardProps {
  board: BoardResponse;
  /** Chave do quadro no cache (o otimista age nela). */
  queryKey: QueryKey;
  /** Monta o link da grade filtrada por etapa (cards além do limite da coluna). */
  gridHref: (stageId: string) => string;
}

export function KanbanBoard({ board, queryKey, gridHref }: KanbanBoardProps) {
  const today = todayDateOnly();
  const [overlay, setOverlay] = useState<Columns | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pendingLost, setPendingLost] = useState<PendingLost | null>(null);
  const [lostReason, setLostReason] = useState('');
  const origin = useRef<{ stageId: string; index: number } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const boardHeight = useBoardHeight(boardRef);
  // O overlay do arraste vai para o <body>: dentro da página ele herdaria o `transform` da
  // animação de entrada (animate-rise) e o card desenhado ficaria longe do cursor.
  const isClient = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  /** Card pego pelo teclado (Espaço) e o texto anunciado aos leitores de tela. */
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const move = useMoveDeal(queryKey, { onApplied: () => setOverlay(null) });

  const columns = overlay ?? columnsOf(board);
  const stageById = new Map(board.stages.map((column) => [column.stage.id, column.stage]));

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
  );
  const stageOrder = board.stages.map((column) => column.stage.id);

  const containerOf = (id: UniqueIdentifier, source: Columns = columns): string | undefined => {
    const key = String(id);
    if (key.startsWith(COLUMN_PREFIX)) return key.slice(COLUMN_PREFIX.length);
    return Object.keys(source).find((stageId) => source[stageId]!.some((d) => d.id === key));
  };

  const findDeal = (id: UniqueIdentifier): DealCardData | undefined => {
    for (const deals of Object.values(columns)) {
      const found = deals.find((deal) => deal.id === String(id));
      if (found) return found;
    }
    return undefined;
  };

  const describePlace = (id: UniqueIdentifier | undefined): string => {
    if (id === undefined) return 'fora das etapas';
    const stageId = containerOf(id);
    const stage = stageId ? stageById.get(stageId) : undefined;
    if (!stageId || !stage) return 'fora das etapas';
    const deals = columns[stageId] ?? [];
    const index = deals.findIndex((deal) => deal.id === String(id));
    return index >= 0
      ? `etapa ${stage.name}, posição ${index + 1} de ${deals.length}`
      : `etapa ${stage.name}`;
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Card ${findDeal(active.id)?.title ?? ''} pego, em ${describePlace(active.id)}.`,
    onDragOver: ({ active, over }) =>
      `Card ${findDeal(active.id)?.title ?? ''} sobre ${describePlace(over?.id ?? active.id)}.`,
    onDragEnd: ({ active }) =>
      `Card ${findDeal(active.id)?.title ?? ''} solto em ${describePlace(active.id)}.`,
    onDragCancel: ({ active }) =>
      `Movimento cancelado. O card ${findDeal(active.id)?.title ?? ''} voltou ao lugar.`,
  };

  const reset = () => {
    setOverlay(null);
    setActiveId(null);
    setPickedId(null);
    origin.current = null;
  };

  /**
   * Soltar (mouse, toque ou teclado): `finalColumns` já tem o card no lugar novo. Sem mudança,
   * desfaz; destino "perdido" pede o motivo; senão chama o mover otimista.
   */
  const commit = (dealId: string, finalColumns: Columns) => {
    const start = origin.current;
    const place = findPlace(finalColumns, dealId);
    origin.current = null;
    setPickedId(null);
    if (!start || !place) return reset();
    if (place.stageId === start.stageId && place.index === start.index) return reset();

    const deals = finalColumns[place.stageId]!;
    const previousDealId = place.index > 0 ? deals[place.index - 1]!.id : null;
    const target = stageById.get(place.stageId);
    const fromKind = stageById.get(start.stageId)?.kind;
    setOverlay(finalColumns);
    if (target?.kind === 'LOST' && fromKind !== 'LOST') {
      // O card fica no destino enquanto o motivo é pedido; cancelar devolve ao lugar.
      setLostReason('');
      setPendingLost({
        dealId,
        stageId: place.stageId,
        previousDealId,
        title: deals[place.index]!.title,
        stageName: target.name,
      });
      return;
    }
    move.mutate({ dealId, stageId: place.stageId, previousDealId });
  };

  const placeText = (source: Columns, dealId: string) => {
    const place = findPlace(source, dealId);
    const stage = place && stageById.get(place.stageId);
    if (!place || !stage) return 'fora das etapas';
    return `etapa ${stage.name}, posição ${place.index + 1} de ${source[place.stageId]!.length}`;
  };

  const handleCardKey = (dealId: string, event: KeyboardEvent<HTMLElement>) => {
    if (activeId || pendingLost) return;
    const title = findDeal(dealId)?.title ?? '';
    if (event.key === ' ' || event.code === 'Space') {
      event.preventDefault();
      if (pickedId === dealId && overlay) {
        setMessage(`Card ${title} solto em ${placeText(overlay, dealId)}.`);
        commit(dealId, overlay);
        return;
      }
      const snapshot = columnsOf(board);
      const place = findPlace(snapshot, dealId);
      if (!place) return;
      origin.current = place;
      setOverlay(snapshot);
      setPickedId(dealId);
      setMessage(
        `Card ${title} pego, em ${placeText(snapshot, dealId)}. Setas movem, Espaço solta, Esc cancela.`,
      );
      return;
    }
    if (pickedId !== dealId || !overlay) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      reset();
      setMessage(`Movimento cancelado. O card ${title} voltou ao lugar.`);
      return;
    }
    const direction = KEY_DIRECTIONS[event.key];
    if (!direction) return;
    event.preventDefault();
    const next = stepCard(overlay, stageOrder, dealId, direction);
    if (!next) {
      setMessage(`Card ${title} já está no limite, em ${placeText(overlay, dealId)}.`);
      return;
    }
    setOverlay(next);
    setMessage(`Card ${title} em ${placeText(next, dealId)}.`);
  };

  // Ao trocar de coluna o card é remontado: o foco volta para ele e ele aparece na tela.
  useEffect(() => {
    if (!pickedId) return;
    const node = document.querySelector<HTMLElement>(`[data-deal-id="${pickedId}"]`);
    if (node && document.activeElement !== node) node.focus();
    node?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [pickedId, overlay]);

  const handleDragStart = ({ active }: DragStartEvent) => {
    setPickedId(null);
    const snapshot = columnsOf(board);
    const stageId = containerOf(active.id, snapshot);
    if (!stageId) return;
    origin.current = {
      stageId,
      index: snapshot[stageId]!.findIndex((deal) => deal.id === String(active.id)),
    };
    setActiveId(String(active.id));
    setOverlay(snapshot);
  };

  // Entre colunas, o card muda de lista já durante o arraste (para a coluna de destino abrir
  // espaço); dentro da mesma coluna o SortableContext só desloca os vizinhos.
  const handleDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const translated = active.rect.current.translated;
    const below = !!translated && translated.top > over.rect.top + over.rect.height / 2;
    // Atualização funcional: vários eventos podem chegar antes do próximo render.
    setOverlay((current) => {
      if (!current) return current;
      const from = containerOf(active.id, current);
      const to = containerOf(over.id, current);
      if (!from || !to || from === to) return current;
      const fromDeals = current[from]!;
      const toDeals = current[to]!;
      const moving = fromDeals.find((deal) => deal.id === String(active.id));
      if (!moving) return current;
      const overIndex = toDeals.findIndex((deal) => deal.id === String(over.id));
      const index = overIndex >= 0 ? overIndex + (below ? 1 : 0) : toDeals.length;
      return {
        ...current,
        [from]: fromDeals.filter((deal) => deal.id !== moving.id),
        [to]: [...toDeals.slice(0, index), moving, ...toDeals.slice(index)],
      };
    });
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (!over || !overlay || !origin.current) return reset();
    const dealId = String(active.id);
    const stageId = containerOf(active.id, overlay);
    if (!stageId) return reset();
    let deals = overlay[stageId]!;
    const activeIndex = deals.findIndex((deal) => deal.id === dealId);
    const overIndex = deals.findIndex((deal) => deal.id === String(over.id));
    if (overIndex >= 0 && overIndex !== activeIndex) {
      deals = arrayMove(deals, activeIndex, overIndex);
    }
    commit(dealId, { ...overlay, [stageId]: deals });
  };

  const confirmLost = () => {
    if (!pendingLost) return;
    const reason = lostReason.trim();
    move.mutate({
      dealId: pendingLost.dealId,
      stageId: pendingLost.stageId,
      previousDealId: pendingLost.previousDealId,
      ...(reason ? { lostReason: reason } : {}),
    });
    setPendingLost(null);
  };

  const cancelLost = () => {
    setPendingLost(null);
    reset();
  };

  const activeDeal = activeId ? findDeal(activeId) : undefined;
  const activeContainer = activeId ? containerOf(activeId) : undefined;
  const pickedContainer = pickedId ? containerOf(pickedId) : undefined;

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={reset}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable:
              'Para mover o card, pressione Espaço. Use as setas para trocar de posição ou de etapa, Espaço para soltar e Esc para cancelar. Enter abre a negociação.',
          },
        }}
      >
        <div
          ref={boardRef}
          style={boardHeight ? { height: boardHeight } : undefined}
          className="relative -mx-4 flex min-h-105 snap-x snap-mandatory items-stretch gap-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:snap-none sm:px-0"
          aria-label="Quadro de negociações"
          role="region"
          tabIndex={-1}
        >
          {board.stages.map((column) => (
            <KanbanColumn
              key={column.stage.id}
              stage={column.stage}
              deals={columns[column.stage.id] ?? []}
              total={column.total}
              totalExpectedPremium={column.totalExpectedPremium}
              today={today}
              highlighted={
                (!!activeId && activeContainer === column.stage.id) ||
                (!!pickedId && pickedContainer === column.stage.id)
              }
              moreHref={gridHref(column.stage.id)}
              pickedId={pickedId}
              onCardKey={handleCardKey}
            />
          ))}
        </div>
        {isClient &&
          createPortal(
            <DragOverlay zIndex={60}>
              {activeDeal ? <DealCard deal={activeDeal} today={today} overlay /> : null}
            </DragOverlay>,
            document.body,
          )}
      </DndContext>
      <div aria-live="assertive" aria-atomic="true" className="sr-only">
        {message}
      </div>

      <Dialog
        open={!!pendingLost}
        onClose={cancelLost}
        size="sm"
        title="Marcar como perdida"
        description={
          pendingLost && (
            <>
              <b className="font-medium text-forest-950">{pendingLost.title}</b> vai para{' '}
              {pendingLost.stageName}. Registre o motivo para consultar depois.
            </>
          )
        }
        footer={
          <>
            <Button variant="ghost" onClick={cancelLost}>
              Cancelar
            </Button>
            <Button variant="dark" icon="lucide:thumbs-down" onClick={confirmLost}>
              Marcar como perdida
            </Button>
          </>
        }
      >
        <Field label="Motivo da perda" optional hint={`${lostReason.length}/${MAX_LOST_REASON}`}>
          <Textarea
            rows={3}
            maxLength={MAX_LOST_REASON}
            value={lostReason}
            onChange={(event) => setLostReason(event.target.value)}
            placeholder="Ex.: preço acima da concorrência"
          />
        </Field>
      </Dialog>
    </>
  );
}
