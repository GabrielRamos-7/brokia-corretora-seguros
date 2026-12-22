// Repasses (PRD, seção 8.12): listagem com totais, detalhe, pagamento individual (C10) e em lote
// (C11). Agentes e produtores veem só os repasses em que são o beneficiário. Sem Fastify.
import type {
  SplitPageResponse,
  SplitPayBatchBody,
  SplitPayBatchResponse,
  SplitPayBody,
  SplitResponse,
  SplitsFilter,
} from '@brokia/shared';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import { buildPortfolioScope } from '../../shared/auth/portfolio-scope.js';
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
  type PaginationQuery,
  type Sort,
} from '../../shared/http/pagination.js';
import { sumMoney, toApi } from '../../shared/money/money.js';
import * as repo from './commissions.repository.js';
import { toSplitSummary } from './commissions.service.js';

const NOT_FOUND = 'Payout not found.';
const NOT_PENDING = 'Only pending payouts can be paid.';
const NOT_RECEIVED = 'The commission has not been received from the insurer yet.';
const RACE = 'The payout was changed by another request; reload it and try again.';

type Sortable = 'competenceDate' | 'createdAt' | 'amount';

function toResponse(row: repo.SplitRow): SplitResponse {
  const commission = row.commission;
  return {
    ...toSplitSummary(row),
    commission: {
      id: commission.id,
      kind: commission.kind,
      status: commission.status,
      amount: toApi(commission.amount),
      ratePercent: toApi(commission.ratePercent),
      competenceDate: formatDateOnly(commission.competenceDate),
      settledAt: commission.settledAt ? formatDateOnly(commission.settledAt) : null,
    },
    policy: commission.policy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** C10: só PENDING (`409`); REGULAR exige a comissão de origem liquidada (`422`). */
function assertPayable(row: repo.SplitRow) {
  if (row.status !== 'PENDING') throw new ConflictError(NOT_PENDING);
  if (row.kind === 'REGULAR' && row.commission.status !== 'SETTLED') {
    throw new ValidationError(NOT_RECEIVED);
  }
}

function assertPaidAt(paidAt: string) {
  if (paidAt > todayInSaoPaulo()) {
    throw new ValidationError('The payment date cannot be in the future.');
  }
}

async function reloadMany(db: TenantClient, ids: readonly string[]) {
  return repo.findSplitsByIds(db, ids);
}

// ---------- Consultas ----------

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & SplitsFilter & { sort: Sort<Sortable> },
): Promise<SplitPageResponse> {
  assertCan(ctx, 'commissionSplit', 'read');
  const db = getTenantPrisma(ctx);
  const where = repo.splitWhere(buildPortfolioScope(ctx), {
    status: query.status,
    kind: query.kind,
    partnerId: query.partnerId,
    partnerKind: query.partnerKind,
    policyId: query.policyId,
    from: query.from ? parseDateOnly(query.from) : undefined,
    to: query.to ? parseDateOnly(query.to) : undefined,
  });
  const [rows, total] = await repo.listSplits(db, where, query.sort, toSkipTake(query));
  const [groups, released] = await repo.sumSplits(db, where);

  const sumOf = (match: (group: (typeof groups)[number]) => boolean) =>
    sumMoney(groups.filter(match).map((group) => group._sum.amount ?? 0));
  const paid = sumOf((group) => group.status === 'PAID');
  const pendingRegular = sumOf((group) => group.kind === 'REGULAR' && group.status === 'PENDING');
  const payable = sumMoney([released._sum.amount ?? 0]);
  const reversalsToDeduct = sumOf(
    (group) => group.kind === 'REVERSAL' && group.status === 'PENDING',
  );

  return {
    ...buildPage(rows.map(toResponse), total, query),
    totals: {
      paid: toApi(paid),
      payable: toApi(payable),
      awaitingInsurer: toApi(pendingRegular.minus(payable)),
      reversalsToDeduct: toApi(reversalsToDeduct),
      balance: toApi(payable.plus(reversalsToDeduct)),
    },
  };
}

export async function getById(ctx: RequestContext, id: string): Promise<SplitResponse> {
  assertCan(ctx, 'commissionSplit', 'read');
  const row = await repo.findSplit(getTenantPrisma(ctx), id, buildPortfolioScope(ctx));
  if (!row) throw new NotFoundError(NOT_FOUND);
  return toResponse(row);
}

// ---------- Pagamento (C10) ----------

export async function pay(
  ctx: RequestContext,
  id: string,
  input: SplitPayBody,
): Promise<SplitResponse> {
  assertCan(ctx, 'commissionSplit', 'mark-paid');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await repo.findSplit(tx, id, { kind: 'all' });
    if (!before) throw new NotFoundError(NOT_FOUND);
    assertPayable(before);
    assertPaidAt(input.paidAt);

    const count = await repo.markSplitsPaid(
      tx,
      [id],
      parseDateOnly(input.paidAt),
      input.reference ?? null,
    );
    if (count !== 1) throw new ConflictError(RACE);

    const [after] = await reloadMany(tx, [id]);
    await audit.record(tx, ctx, {
      action: 'commission_split.pay',
      entityType: 'commission_split',
      entityId: id,
      before: { status: before.status },
      after: {
        status: after!.status,
        kind: after!.kind,
        partnerId: after!.partnerId,
        commissionId: after!.commissionId,
        amount: toApi(after!.amount),
        paidAt: input.paidAt,
        reference: input.reference ?? null,
      },
    });
    return toResponse(after!);
  });
}

// ---------- Pagamento em lote (C11) ----------

export async function payBatch(
  ctx: RequestContext,
  input: SplitPayBatchBody,
): Promise<SplitPayBatchResponse> {
  assertCan(ctx, 'commissionSplit', 'mark-paid');
  return getTenantPrisma(ctx).$transaction(
    async (tx) => {
      const rows = await repo.findSplitsByIds(tx, input.ids);
      if (rows.length !== input.ids.length) {
        throw new NotFoundError('One or more payouts were not found.');
      }
      const partners = new Set(rows.map((row) => row.partnerId));
      if (partners.size > 1) {
        throw new ValidationError('All payouts in a batch must belong to the same beneficiary.');
      }
      for (const row of rows) assertPayable(row);
      assertPaidAt(input.paidAt);

      const total = sumMoney(rows.map((row) => row.amount));
      if (total.isNegative()) throw new ValidationError('The batch balance is negative.');

      const count = await repo.markSplitsPaid(
        tx,
        input.ids,
        parseDateOnly(input.paidAt),
        input.reference ?? null,
      );
      if (count !== input.ids.length) throw new ConflictError(RACE);

      const after = await reloadMany(tx, input.ids);
      for (const row of after) {
        await audit.record(tx, ctx, {
          action: 'commission_split.pay',
          entityType: 'commission_split',
          entityId: row.id,
          before: { status: 'PENDING' },
          after: {
            status: row.status,
            kind: row.kind,
            partnerId: row.partnerId,
            commissionId: row.commissionId,
            amount: toApi(row.amount),
            paidAt: input.paidAt,
            reference: input.reference ?? null,
            batch: { size: input.ids.length, total: toApi(total) },
          },
        });
      }
      return { paid: after.map(toResponse), total: toApi(total) };
    },
    { timeout: 30_000 },
  );
}
