// Teclado do quadro (PRD, seção 12.5: "teclado acessível"): com o card pego, ↑/↓ trocam de
// posição dentro da coluna e ←/→ levam à coluna vizinha, na mesma posição (ou no fim, se a coluna
// for menor). Trabalha sobre a ordem dos cards, não sobre coordenadas da tela, então não depende
// de rolagem nem do tamanho dos cards. Funções puras: o quadro guarda o resultado em `overlay`.

export type KeyboardDirection = 'up' | 'down' | 'left' | 'right';

export const KEY_DIRECTIONS: Record<string, KeyboardDirection> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

export interface CardPlace {
  stageId: string;
  index: number;
}

/** Coluna e posição (0..n−1) do card, ou `undefined` se ele não está no quadro. */
export function findPlace<T extends { id: string }>(
  columns: Record<string, T[]>,
  dealId: string,
): CardPlace | undefined {
  for (const [stageId, deals] of Object.entries(columns)) {
    const index = deals.findIndex((deal) => deal.id === dealId);
    if (index >= 0) return { stageId, index };
  }
  return undefined;
}

/**
 * As colunas depois de mover `dealId` uma casa em `direction`. `stageOrder` é a ordem das colunas
 * na tela. Sem para onde ir (topo, fim, primeira ou última coluna) devolve `null`.
 */
export function stepCard<T extends { id: string }>(
  columns: Record<string, T[]>,
  stageOrder: readonly string[],
  dealId: string,
  direction: KeyboardDirection,
): Record<string, T[]> | null {
  const place = findPlace(columns, dealId);
  if (!place) return null;
  const deals = columns[place.stageId]!;
  const card = deals[place.index]!;

  if (direction === 'up' || direction === 'down') {
    const to = place.index + (direction === 'down' ? 1 : -1);
    if (to < 0 || to >= deals.length) return null;
    const next = [...deals];
    next.splice(place.index, 1);
    next.splice(to, 0, card);
    return { ...columns, [place.stageId]: next };
  }

  const column = stageOrder.indexOf(place.stageId) + (direction === 'right' ? 1 : -1);
  const targetId = stageOrder[column];
  if (column < 0 || !targetId) return null;
  const target = columns[targetId] ?? [];
  const index = Math.min(place.index, target.length);
  return {
    ...columns,
    [place.stageId]: deals.filter((deal) => deal.id !== dealId),
    [targetId]: [...target.slice(0, index), card, ...target.slice(index)],
  };
}
