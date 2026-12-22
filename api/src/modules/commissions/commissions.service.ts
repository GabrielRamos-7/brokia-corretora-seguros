// Comissões da corretora (PRD, seção 8.12): geração no pagamento da parcela (C1, C2, C4, C5, C12),
// cancelamento ao desfazer o pagamento (C8), estornos (C6, C7), liquidação (C9), listagem e resumo
// (C15). A geração e os estornos rodam dentro da transação de quem os chama. Sem Fastify.
import type {
  CommissionResponse,
  CommissionSettleBody,
  CommissionSource,
  CommissionsFilter,
  CommissionsSummaryQuery,
  CommissionsSummaryResponse,
  CommissionSplitSummary,
} from '@brokia/shared';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { formatDateOnly, parseDateOnly, todayInSaoPaulo } from '../../shared/date/date.js';
import { getTenantPrisma, type TenantClient } from '../../shared/db/tenant-prisma.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/domain-errors.js';
import {
  buildPage,
  toSkipTake,
  type Page,
  type PaginationQuery,
  type Sort,
} from '../../shared/http/pagination.js';
import { D, sumMoney, toApi, type DecimalValue } from '../../shared/money/money.js';
import { calculateSplits, commissionAmount, sharesWithinLimit } from './commission-calc.js';
import * as repo from './commissions.repository.js';

const NOT_FOUND = 'Commission not found.';
const SETTLED =
  'The commission of this installment has already been settled; register a refund endorsement or cancel the policy.';
const SHARE_LIMIT = 'The agent and producer shares add up to more than 100%.';

type Sortable = 'competenceDate' | 'createdAt' | 'amount';

// ---------- Serialização ----------

function sourceOf(sourceKey: string): CommissionSource {
  if (sourceKey.startsWith('endorsement:')) return 'ENDORSEMENT';
  if (sourceKey.startsWith('cancellation:')) return 'CANCELLATION';
  return 'INSTALLMENT';
}

export function toSplitSummary(
  row: Pick<
    repo.SplitRow,
    | 'id'
    | 'partner'
    | 'kind'
    | 'sharePercent'
    | 'amount'
    | 'status'
    | 'paidAt'
    | 'paymentReference'
    | 'reversedAt'
    | 'reversalReason'
  >,
): CommissionSplitSummary {
  return {
    id: row.id,
    partner: row.partner,
    kind: row.kind,
    sharePercent: toApi(row.sharePercent),
    amount: toApi(row.amount),
    status: row.status,
    paidAt: row.paidAt ? formatDateOnly(row.paidAt) : null,
    paymentReference: row.paymentReference,
    reversedAt: row.reversedAt?.toISOString() ?? null,
    reversalReason: row.reversalReason,
  };
}

function toResponse(row: repo.CommissionRow): CommissionResponse {
  const splitsAmount = sumMoney(
    row.splits.filter((split) => split.status !== 'REVERSED').map((split) => split.amount),
  );
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    source: sourceOf(row.sourceKey),
    policy: row.policy,
    installment: row.installment,
    endorsement: row.endorsement,
    baseAmount: toApi(row.baseAmount),
    ratePercent: toApi(row.ratePercent),
    amount: toApi(row.amount),
    splitsAmount: toApi(splitsAmount),
    retainedAmount: toApi(new D(row.amount).minus(splitsAmount)),
    competenceDate: formatDateOnly(row.competenceDate),
    settledAt: row.settledAt ? formatDateOnly(row.settledAt) : null,
    settlementReference: row.settlementReference,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    cancelReason: row.cancelReason,
    splits: row.splits.map(toSplitSummary),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadOrFail(db: TenantClient, id: string) {
  const row = await repo.findCommission(db, id);
  if (!row) throw new NotFoundError(NOT_FOUND);
  return row;
}

// ---------- Geração (dentro da transação de quem chama) ----------

interface GenerateInput {
  policyId: string;
  sourceKey: string;
  kind: 'REGULAR' | 'REVERSAL';
  baseAmount: DecimalValue;
  competenceDate: string;
  installmentId?: string;
  endorsementId?: string;
}

/**
 * Cria a comissão e os repasses com os percentuais congelados da apólice (C2–C5). Idempotente pelo
 * `sourceKey` (C12): se já existe uma comissão com a chave, devolve a existente sem criar nada.
 */
async function generate(
  tx: TenantClient,
  ctx: RequestContext,
  input: GenerateInput,
): Promise<{ id: string; created: boolean }> {
  const existing = await repo.findBySourceKey(tx, input.sourceKey);
  if (existing) return { id: existing.id, created: false };

  const policy = await repo.findPolicyForCommission(tx, input.policyId);
  if (!policy) throw new NotFoundError('Policy not found.');
  // C4: a apólice já foi validada na geração e pelo CHECK do banco; revalida por segurança.
  if (!sharesWithinLimit(policy.agentSharePercent, policy.producerSharePercent)) {
    throw new ValidationError(SHARE_LIMIT);
  }

  const amount = commissionAmount(input.baseAmount, policy.commissionRatePercent);
  const created = await repo.createCommission(tx, {
    sourceKey: input.sourceKey,
    kind: input.kind,
    status: 'PENDING',
    policyId: policy.id,
    installmentId: input.installmentId ?? null,
    endorsementId: input.endorsementId ?? null,
    baseAmount: toApi(input.baseAmount),
    ratePercent: policy.commissionRatePercent,
    amount: toApi(amount),
    competenceDate: parseDateOnly(input.competenceDate),
  });
  const splits = calculateSplits(amount, policy);
  await repo.createSplits(
    tx,
    splits.map((split) => ({
      commissionId: created.id,
      partnerId: split.partnerId,
      kind: input.kind,
      sharePercent: toApi(split.sharePercent),
      amount: toApi(split.amount),
      status: 'PENDING' as const,
    })),
  );

  await audit.record(tx, ctx, {
    action: 'commission.create',
    entityType: 'commission',
    entityId: created.id,
    after: {
      kind: input.kind,
      sourceKey: input.sourceKey,
      policyId: policy.id,
      baseAmount: toApi(input.baseAmount),
      ratePercent: toApi(policy.commissionRatePercent),
      amount: toApi(amount),
      competenceDate: input.competenceDate,
      splits: splits.map((split) => ({
        partnerId: split.partnerId,
        sharePercent: toApi(split.sharePercent),
        amount: toApi(split.amount),
      })),
    },
  });
  return { id: created.id, created: true };
}

/**
 * C1: comissão REGULAR da parcela paga, na mesma transação do pagamento. Base = `netAmount` da
 * parcela; competência = data do pagamento. `sourceKey = installment:<id>`.
 */
export function generateForInstallment(
  tx: TenantClient,
  ctx: RequestContext,
  installment: { id: string; policyId: string; netAmount: DecimalValue; paidAt: string },
) {
  return generate(tx, ctx, {
    policyId: installment.policyId,
    sourceKey: `installment:${installment.id}`,
    kind: 'REGULAR',
    baseAmount: installment.netAmount,
    competenceDate: installment.paidAt,
    installmentId: installment.id,
  });
}

/**
 * C8: ao desfazer o pagamento, a comissão PENDING da parcela é cancelada e os repasses estornados.
 * Comissão já liquidada → `409`. Devolve o id da comissão cancelada (ou `null` se não havia).
 */
export async function cancelForInstallment(
  tx: TenantClient,
  ctx: RequestContext,
  installmentId: string,
  reason: string,
): Promise<string | null> {
  const commission = await repo.findActiveInstallmentCommission(tx, installmentId);
  if (!commission) return null;
  if (commission.status === 'SETTLED') throw new ConflictError(SETTLED);
  if (!(await repo.cancelPendingCommission(tx, commission, reason))) {
    throw new ConflictError(SETTLED);
  }
  await audit.record(tx, ctx, {
    action: 'commission.cancel',
    entityType: 'commission',
    entityId: commission.id,
    before: { status: 'PENDING' },
    after: { status: 'CANCELLED', reason, installmentId, splitsStatus: 'REVERSED' },
  });
  return commission.id;
}

/**
 * C6: estorno do cancelamento com restituição. Base = −`refundNetPremium`; competência = data do
 * cancelamento; `sourceKey = cancellation:<policyId>`. Sem restituição, nada é gerado.
 */
export async function generateCancellationReversal(
  tx: TenantClient,
  ctx: RequestContext,
  input: { policyId: string; refundNetPremium: DecimalValue; cancellationDate: string },
): Promise<string | null> {
  const refund = new D(input.refundNetPremium);
  if (!refund.gt(0)) return null;
  const result = await generate(tx, ctx, {
    policyId: input.policyId,
    sourceKey: `cancellation:${input.policyId}`,
    kind: 'REVERSAL',
    baseAmount: refund.negated(),
    competenceDate: input.cancellationDate,
  });
  return result.id;
}

/**
 * C7: estorno do endosso emitido com `premiumDelta < 0`. Base = `premiumDelta`; competência = data
 * de emissão; `sourceKey = endorsement:<id>`.
 */
export async function generateEndorsementReversal(
  tx: TenantClient,
  ctx: RequestContext,
  input: { policyId: string; endorsementId: string; premiumDelta: DecimalValue; issueDate: string },
): Promise<string | null> {
  const delta = new D(input.premiumDelta);
  if (!delta.isNegative()) return null;
  const result = await generate(tx, ctx, {
    policyId: input.policyId,
    sourceKey: `endorsement:${input.endorsementId}`,
    kind: 'REVERSAL',
    baseAmount: delta,
    competenceDate: input.issueDate,
    endorsementId: input.endorsementId,
  });
  return result.id;
}

// ---------- Consultas ----------

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & CommissionsFilter & { sort: Sort<Sortable> },
): Promise<Page<CommissionResponse>> {
  assertCan(ctx, 'commission', 'read');
  const [rows, total] = await repo.listCommissions(
    getTenantPrisma(ctx),
    {
      status: query.status,
      kind: query.kind,
      insurerId: query.insurerId,
      policyId: query.policyId,
      producerId: query.producerId,
      agentId: query.agentId,
      competenceFrom: query.competenceFrom ? parseDateOnly(query.competenceFrom) : undefined,
      competenceTo: query.competenceTo ? parseDateOnly(query.competenceTo) : undefined,
    },
    query.sort,
    toSkipTake(query),
  );
  return buildPage(rows.map(toResponse), total, query);
}

export async function getById(ctx: RequestContext, id: string): Promise<CommissionResponse> {
  assertCan(ctx, 'commission', 'read');
  return toResponse(await loadOrFail(getTenantPrisma(ctx), id));
}

/** Totais do período (seção 8.12.4) e a comissão prevista (C15), sempre calculados aqui. */
export async function summary(
  ctx: RequestContext,
  query: CommissionsSummaryQuery,
): Promise<CommissionsSummaryResponse> {
  assertCan(ctx, 'commission', 'read');
  const db = getTenantPrisma(ctx);
  const from = query.competenceFrom ? parseDateOnly(query.competenceFrom) : undefined;
  const to = query.competenceTo ? parseDateOnly(query.competenceTo) : undefined;

  const groups = await repo.sumByKindAndStatus(db, from, to);
  const sumOf = (match: (group: (typeof groups)[number]) => boolean) =>
    sumMoney(groups.filter(match).map((group) => group._sum.amount ?? 0));
  const received = sumOf((group) => group.kind === 'REGULAR' && group.status === 'SETTLED');
  const receivable = sumOf((group) => group.kind === 'REGULAR' && group.status === 'PENDING');
  const reversals = sumOf((group) => group.kind === 'REVERSAL');

  const open = await repo.openInstallmentsForForecast(db, from, to);
  const expected = sumMoney(
    open.map((installment) =>
      commissionAmount(installment.netAmount, installment.policy.commissionRatePercent),
    ),
  );

  return {
    received: toApi(received),
    receivable: toApi(receivable),
    reversals: toApi(reversals),
    net: toApi(received.plus(receivable).plus(reversals)),
    expected: toApi(expected),
  };
}

// ---------- Liquidação (C9) ----------

export async function settle(
  ctx: RequestContext,
  id: string,
  input: CommissionSettleBody,
): Promise<CommissionResponse> {
  assertCan(ctx, 'commission', 'settle');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await loadOrFail(tx, id);
    if (before.status !== 'PENDING') {
      throw new ConflictError('Only pending commissions can be settled.');
    }
    if (input.settledAt > todayInSaoPaulo()) {
      throw new ValidationError('The settlement date cannot be in the future.');
    }
    const competenceDate = formatDateOnly(before.competenceDate);
    if (input.settledAt < competenceDate) {
      throw new ValidationError(
        `The settlement date cannot be before the competence date (${competenceDate}).`,
      );
    }

    const ok = await repo.updateCommissionIfStatus(tx, id, 'PENDING', {
      status: 'SETTLED',
      settledAt: parseDateOnly(input.settledAt),
      settlementReference: input.reference ?? null,
    });
    if (!ok) throw new ConflictError('Only pending commissions can be settled.');

    const after = await loadOrFail(tx, id);
    await audit.record(tx, ctx, {
      action: 'commission.settle',
      entityType: 'commission',
      entityId: id,
      before: { status: before.status },
      after: {
        status: after.status,
        kind: after.kind,
        amount: toApi(after.amount),
        settledAt: input.settledAt,
        reference: input.reference ?? null,
      },
    });
    return toResponse(after);
  });
}
