// Posição de um card na coluna (PRD, seção 8.13). Funções puras: o serviço passa os vizinhos lidos
// do banco. Lacunas de 1024; sem lacuna entre os vizinhos, a coluna é renumerada (`i × 1024`).

export const POSITION_GAP = 1024;

/** Limites seguros de `Int` (Postgres int4) antes de forçar a renumeração. */
const MIN_POSITION = -(2 ** 30);
const MAX_POSITION = 2 ** 30;

export interface Neighbors {
  /** Card imediatamente acima (`null` = topo). */
  previous: number | null;
  /** Card imediatamente abaixo (`null` = fim). */
  next: number | null;
}

/**
 * Posição entre os vizinhos, ou `null` quando não há lacuna (diferença < 2) ou o valor sairia da
 * faixa segura: o chamador renumera a coluna e chama de novo.
 */
export function positionBetween({ previous, next }: Neighbors): number | null {
  let position: number;
  if (previous === null && next === null) position = 0;
  else if (previous === null) position = next! - POSITION_GAP;
  else if (next === null) position = previous + POSITION_GAP;
  else {
    if (next - previous < 2) return null;
    position = Math.floor((previous + next) / 2);
  }
  return position < MIN_POSITION || position > MAX_POSITION ? null : position;
}

/** Fim da coluna: `último + 1024` (coluna vazia → 0). */
export function endPosition(last: number | null): number {
  return last === null ? 0 : last + POSITION_GAP;
}

/** Posições renumeradas da coluna, na ordem atual: 0, 1024, 2048… */
export function renumbered(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index * POSITION_GAP);
}
