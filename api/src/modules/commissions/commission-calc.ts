// Cálculo da comissão e dos repasses (PRD, seção 8.12: C2, C4, C5, C6, C7). Funções puras, sem
// banco: o serviço passa os percentuais congelados da apólice.
import { D, money, type DecimalValue } from '../../shared/money/money.js';
import type { Decimal } from 'decimal.js';

/** agente + produtor ≤ 100% (C4). */
export function sharesWithinLimit(agentShare: DecimalValue, producerShare: DecimalValue): boolean {
  return new D(agentShare).plus(producerShare).lte(100);
}

/** C2: `round2(base × taxa / 100)`, meio para cima. No estorno, o sinal vem da base. */
export function commissionAmount(baseAmount: DecimalValue, ratePercent: DecimalValue): Decimal {
  const base = new D(baseAmount);
  const value = money(base.abs().mul(ratePercent).div(100));
  return base.isNegative() ? value.negated() : value;
}

export interface SplitShare {
  partnerId: string;
  sharePercent: Decimal;
  amount: Decimal;
}

export interface SplitInput {
  agentId: string | null;
  agentSharePercent: DecimalValue;
  producerId: string | null;
  producerSharePercent: DecimalValue;
}

/**
 * Repasses de uma comissão (C4, C5). Só para beneficiário presente e percentual > 0. O do produtor
 * é arredondado primeiro; o do agente é ajustado para baixo se a soma passar do valor da comissão,
 * para a corretora nunca reter valor negativo. O cálculo é feito sobre o valor absoluto e o sinal
 * da comissão é reaplicado (estornos simétricos aos repasses originais).
 */
export function calculateSplits(commission: DecimalValue, input: SplitInput): SplitShare[] {
  const total = new D(commission);
  const absolute = total.abs();
  const sign = (value: Decimal) => (total.isNegative() ? value.negated() : value);
  const splits: SplitShare[] = [];

  let producerAmount = new D(0);
  const producerShare = new D(input.producerSharePercent);
  if (input.producerId && producerShare.gt(0)) {
    producerAmount = money(absolute.mul(producerShare).div(100));
    splits.push({
      partnerId: input.producerId,
      sharePercent: producerShare,
      amount: sign(producerAmount),
    });
  }

  const agentShare = new D(input.agentSharePercent);
  if (input.agentId && agentShare.gt(0)) {
    let agentAmount = money(absolute.mul(agentShare).div(100));
    const room = absolute.minus(producerAmount);
    if (agentAmount.gt(room)) agentAmount = room.isNegative() ? new D(0) : room;
    // Agente primeiro na lista (mesma ordem da tela: agente, produtor).
    splits.unshift({
      partnerId: input.agentId,
      sharePercent: agentShare,
      amount: sign(agentAmount),
    });
  }
  return splits;
}
