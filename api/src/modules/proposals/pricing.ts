// Cálculo de prêmios e plano de parcelas (PRD, seções 8.7.1 e 8.8.1). Fonte única do cálculo:
// a prévia (`POST /proposals/calculate`), a gravação da proposta e a geração da apólice usam esta
// função. Sempre com decimal.js; o frontend nunca calcula.
import { addMonths } from '../../shared/date/date.js';
import { D, money, splitInstallments, toApi, type DecimalValue } from '../../shared/money/money.js';

export interface PricingInput {
  netPremium: DecimalValue;
  policyFee: DecimalValue;
  iofRatePercent: DecimalValue;
}

export interface Pricing {
  iofAmount: string;
  totalPremium: string;
}

/** IOF = round2((prêmio líquido + custo de apólice) × alíquota / 100); total = soma dos três. */
export function calculatePricing(input: PricingInput): Pricing {
  const net = money(input.netPremium);
  const fee = money(input.policyFee);
  const iof = money(net.plus(fee).mul(new D(input.iofRatePercent)).div(100));
  return { iofAmount: toApi(iof), totalPremium: toApi(net.plus(fee).plus(iof)) };
}

export interface PlannedInstallment {
  sequence: number;
  dueDate: string;
  amount: string;
  netAmount: string;
}

/**
 * Parcelas mensais a partir de `firstDueDate` (mesmo dia do mês; meses mais curtos usam o último
 * dia). O resto dos centavos vai para a 1ª parcela, no total e no líquido.
 */
export function planInstallments(input: {
  totalPremium: DecimalValue;
  netPremium: DecimalValue;
  installmentsCount: number;
  firstDueDate: string;
}): PlannedInstallment[] {
  const amounts = splitInstallments(input.totalPremium, input.installmentsCount);
  const nets = splitInstallments(input.netPremium, input.installmentsCount);
  return amounts.map((amount, index) => ({
    sequence: index + 1,
    dueDate: addMonths(input.firstDueDate, index),
    amount: toApi(amount),
    netAmount: toApi(nets[index]!),
  }));
}
