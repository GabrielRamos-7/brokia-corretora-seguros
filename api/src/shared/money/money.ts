// Dinheiro e percentuais com precisão decimal (PRD, seção 5.6). NUNCA use number/float para valores.
import { Decimal } from 'decimal.js';

export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type DecimalValue = Decimal.Value;

/** Arredonda para 2 casas (meio para cima). */
export const money = (v: DecimalValue): Decimal => new D(v).toDecimalPlaces(2, D.ROUND_HALF_UP);

/** base × pct / 100, arredondado para 2 casas. */
export const percentOf = (base: DecimalValue, pct: DecimalValue): Decimal =>
  money(new D(base).mul(pct).div(100));

/** Formato da API: string com 2 casas ("1234.56"). */
export const toApi = (v: DecimalValue): string => new D(v).toFixed(2);

/** Soma valores monetários sem perda de precisão. */
export const sumMoney = (values: DecimalValue[]): Decimal =>
  money(values.reduce<Decimal>((acc, v) => acc.plus(v), new D(0)));

/** Divide um total em n parcelas; o resto dos centavos vai para a 1ª parcela. */
export function splitInstallments(total: DecimalValue, n: number): Decimal[] {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('Invalid number of installments.');
  const t = money(total);
  const base = t.div(n).toDecimalPlaces(2, D.ROUND_DOWN);
  const remainder = t.minus(base.mul(n));
  return Array.from({ length: n }, (_, i) => (i === 0 ? base.plus(remainder) : base));
}
