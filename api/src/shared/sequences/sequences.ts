// Números sequenciais por corretora e ano: PRP-2026-000123 (propostas), SIN-2026-000045 (sinistros).
// DEVE ser chamado dentro da transação que cria o registro, com o cliente de tenant.
import { currentYearInSaoPaulo } from '../date/date.js';
import type { TenantTx } from '../db/tenant-prisma.js';

export type SequencePrefix = 'PRP' | 'SIN';

const SEQUENCE_KEY: Record<SequencePrefix, string> = { PRP: 'proposal', SIN: 'claim' };

export function formatSequenceNumber(prefix: SequencePrefix, year: number, value: number): string {
  return `${prefix}-${year}-${String(value).padStart(6, '0')}`;
}

/**
 * Garante a linha da sequência e a incrementa de forma atômica.
 *
 * 1. `createMany({ skipDuplicates })` vira `INSERT ... ON CONFLICT DO NOTHING`: duas transações
 *    criando a primeira linha do ano ao mesmo tempo não geram erro (um erro abortaria a transação).
 * 2. `update` com `increment` trava a linha até o fim da transação, então números não se repetem.
 *
 * O `brokerageId` é o do contexto; a extensão de tenant do `tx` confere e reforça o filtro.
 */
export async function nextSequenceNumber(
  tx: TenantTx,
  brokerageId: string,
  prefix: SequencePrefix,
  year: number = currentYearInSaoPaulo(),
): Promise<string> {
  const key = `${SEQUENCE_KEY[prefix]}:${year}`;
  await tx.brokerageSequence.createMany({
    data: [{ brokerageId, key, value: 0 }],
    skipDuplicates: true,
  });
  const { value } = await tx.brokerageSequence.update({
    where: { brokerageId_key: { brokerageId, key } },
    data: { value: { increment: 1 } },
    select: { value: true },
  });
  return formatSequenceNumber(prefix, year, value);
}
