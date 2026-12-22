// Etapa do seed de demonstração (PRD, seção 8.22) com comissões e repasses em todos os status
// (Sprint 13). As comissões nascem pelos serviços: no pagamento das parcelas, no cancelamento com
// restituição e no endosso de restituição. Esta etapa completa o que bancos de sprints anteriores
// não têm (C13: nenhuma parcela paga sem comissão), desfaz alguns pagamentos (comissões
// canceladas), liquida comissões e paga repasses, individualmente e em lote.
import type { Faker } from '@faker-js/faker';
import {
  commissionSettleBodySchema,
  installmentPayBodySchema,
  installmentRevertBodySchema,
  splitPayBatchBodySchema,
  splitPayBodySchema,
} from '@brokia/shared';
import * as commissions from '../modules/commissions/commissions.service.js';
import * as splits from '../modules/commissions/commission-splits.service.js';
import * as installments from '../modules/policies/installments.service.js';
import type { RequestContext } from '../shared/context/request-context.js';
import { addDays, formatDateOnly, todayInSaoPaulo } from '../shared/date/date.js';
import { getTenantPrisma } from '../shared/db/tenant-prisma.js';
import { D } from '../shared/money/money.js';

const REVERTED_PAYMENTS = 4;
const REPAID_AFTER_REVERT = 2;

/** Data de liquidação/pagamento: alguns dias depois de `from`, nunca no futuro. */
function laterDate(faker: Faker, from: string, today: string, min: number, max: number) {
  const date = addDays(from, faker.number.int({ min, max }));
  return date > today ? today : date;
}

function reference(faker: Faker, prefix: string) {
  return `${prefix}-${faker.string.numeric(8)}`;
}

// ---------- Comissões que faltam (bancos de sprints anteriores) ----------

async function backfill(ctx: RequestContext): Promise<number> {
  const db = getTenantPrisma(ctx);
  let created = 0;

  const paid = await db.policyInstallment.findMany({
    where: {
      status: 'PAID',
      commissions: { none: { kind: 'REGULAR', status: { not: 'CANCELLED' } } },
    },
    select: { id: true, policyId: true, netAmount: true, paidAt: true },
    orderBy: { paidAt: 'asc' },
  });
  for (const installment of paid) {
    const result = await db.$transaction((tx) =>
      commissions.generateForInstallment(tx, ctx, {
        id: installment.id,
        policyId: installment.policyId,
        netAmount: installment.netAmount,
        paidAt: formatDateOnly(installment.paidAt!),
      }),
    );
    if (result.created) created += 1;
  }

  const cancelled = await db.policy.findMany({
    where: { status: 'CANCELLED', refundNetPremium: { gt: 0 } },
    select: { id: true, refundNetPremium: true, cancellationDate: true },
  });
  for (const policy of cancelled) {
    const id = await db.$transaction((tx) =>
      commissions.generateCancellationReversal(tx, ctx, {
        policyId: policy.id,
        refundNetPremium: policy.refundNetPremium!,
        cancellationDate: formatDateOnly(policy.cancellationDate!),
      }),
    );
    if (id) created += 1;
  }

  const refunds = await db.endorsement.findMany({
    where: { status: 'ISSUED', premiumDelta: { lt: 0 } },
    select: { id: true, policyId: true, premiumDelta: true, issueDate: true },
  });
  for (const endorsement of refunds) {
    const id = await db.$transaction((tx) =>
      commissions.generateEndorsementReversal(tx, ctx, {
        policyId: endorsement.policyId,
        endorsementId: endorsement.id,
        premiumDelta: endorsement.premiumDelta,
        issueDate: formatDateOnly(endorsement.issueDate!),
      }),
    );
    if (id) created += 1;
  }
  return created;
}

// ---------- Pagamentos desfeitos (comissões canceladas) ----------

async function revertSomePayments(ctx: RequestContext, faker: Faker, today: string) {
  const candidates = await getTenantPrisma(ctx).policyInstallment.findMany({
    where: {
      status: 'PAID',
      policy: { status: 'ACTIVE' },
      commissions: { some: { kind: 'REGULAR', status: 'PENDING' } },
    },
    select: { id: true, policyId: true, paidAt: true },
    orderBy: { paidAt: 'desc' },
    take: 40,
  });
  const chosen = faker.helpers.arrayElements(candidates, REVERTED_PAYMENTS);
  for (const [index, installment] of chosen.entries()) {
    await installments.revertPayment(
      ctx,
      installment.policyId,
      installment.id,
      installmentRevertBodySchema.parse({
        reason: faker.helpers.arrayElement([
          'Pagamento estornado pelo banco.',
          'Boleto registrado em duplicidade.',
          'Cheque devolvido.',
        ]),
      }),
    );
    // Algumas são pagas de novo: nova comissão REGULAR para a mesma parcela.
    if (index < REPAID_AFTER_REVERT) {
      await installments.pay(
        ctx,
        installment.policyId,
        installment.id,
        installmentPayBodySchema.parse({
          paidAt: laterDate(faker, formatDateOnly(installment.paidAt!), today, 1, 5),
        }),
      );
    }
  }
  return chosen.length;
}

// ---------- Liquidação ----------

/** Liquida ~75% das comissões com competência há mais de 20 dias; as recentes ficam pendentes. */
async function settleCommissions(ctx: RequestContext, faker: Faker, today: string) {
  const pending = await getTenantPrisma(ctx).commission.findMany({
    where: {
      status: 'PENDING',
      competenceDate: { lt: new Date(`${addDays(today, -20)}T00:00:00Z`) },
    },
    select: { id: true, kind: true, competenceDate: true },
    orderBy: { competenceDate: 'asc' },
  });
  let settled = 0;
  for (const commission of pending) {
    if (faker.number.float() > (commission.kind === 'REGULAR' ? 0.75 : 0.5)) continue;
    const competence = formatDateOnly(commission.competenceDate);
    await commissions.settle(
      ctx,
      commission.id,
      commissionSettleBodySchema.parse({
        settledAt: laterDate(faker, competence, today, 5, 25),
        reference: faker.datatype.boolean() ? reference(faker, 'EXT') : undefined,
      }),
    );
    settled += 1;
  }
  return settled;
}

// ---------- Repasses ----------

/**
 * Por beneficiário: paga individualmente ~60% dos repasses liberados antigos e, para metade dos
 * beneficiários, paga em lote o restante liberado junto com os estornos pendentes (saldo ≥ 0).
 */
async function paySplits(ctx: RequestContext, faker: Faker, today: string) {
  const db = getTenantPrisma(ctx);
  const payable = await db.commissionSplit.findMany({
    where: {
      status: 'PENDING',
      OR: [{ kind: 'REVERSAL' }, { kind: 'REGULAR', commission: { status: 'SETTLED' } }],
    },
    select: {
      id: true,
      kind: true,
      partnerId: true,
      amount: true,
      commission: { select: { settledAt: true, competenceDate: true } },
    },
    orderBy: { commission: { competenceDate: 'asc' } },
  });

  const byPartner = new Map<string, typeof payable>();
  for (const split of payable) {
    byPartner.set(split.partnerId, [...(byPartner.get(split.partnerId) ?? []), split]);
  }

  let individual = 0;
  let batches = 0;
  for (const rows of byPartner.values()) {
    const remaining: typeof payable = [];
    for (const split of rows) {
      if (split.kind === 'REGULAR' && faker.number.float() < 0.6) {
        const settledAt = formatDateOnly(split.commission.settledAt!);
        await splits.pay(
          ctx,
          split.id,
          splitPayBodySchema.parse({
            paidAt: laterDate(faker, settledAt, today, 1, 10),
            reference: faker.datatype.boolean() ? reference(faker, 'PIX') : undefined,
          }),
        );
        individual += 1;
      } else {
        remaining.push(split);
      }
    }

    if (remaining.length === 0 || faker.datatype.boolean()) continue;
    const balance = remaining.reduce((sum, split) => sum.plus(split.amount), new D(0));
    if (balance.isNegative()) continue;
    for (let start = 0; start < remaining.length; start += 200) {
      const chunk = remaining.slice(start, start + 200);
      const chunkBalance = chunk.reduce((sum, split) => sum.plus(split.amount), new D(0));
      if (chunkBalance.isNegative()) continue;
      await splits.payBatch(
        ctx,
        splitPayBatchBodySchema.parse({
          ids: chunk.map((split) => split.id),
          paidAt: today,
          reference: reference(faker, 'LOTE'),
        }),
      );
      batches += 1;
    }
  }
  return { individual, batches };
}

// ---------- Etapa ----------

export async function seedCommissions(
  ctx: RequestContext,
  faker: Faker,
): Promise<{
  backfilled: number;
  reverted: number;
  settled: number;
  splitsPaid: number;
  batches: number;
}> {
  const today = todayInSaoPaulo();
  const backfilled = await backfill(ctx);
  const reverted = await revertSomePayments(ctx, faker, today);
  const settled = await settleCommissions(ctx, faker, today);
  const { individual, batches } = await paySplits(ctx, faker, today);
  return { backfilled, reverted, settled, splitsPaid: individual, batches };
}
