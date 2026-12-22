// Sinistros (PRD, seção 8.10): abertura com as 7 validações, numeração SIN, histórico, transições,
// valores e notas. Sinistro nunca é excluído. Sem Fastify.
import {
  CLAIM_FINAL_STATUSES,
  CLAIM_TRANSITIONS,
  type ClaimCreateBody,
  type ClaimHistoryResponse,
  type ClaimListItem,
  type ClaimNoteBody,
  type ClaimResponse,
  type ClaimsFilter,
  type ClaimStatusBody,
  type ClaimUpdateBody,
} from '@brokia/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import { buildPortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { formatDateOnly, parseDateOnly, todayInSaoPaulo } from '../../shared/date/date.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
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
import { D, toApi, type DecimalValue } from '../../shared/money/money.js';
import { nextSequenceNumber } from '../../shared/sequences/sequences.js';
import * as repo from './claims.repository.js';

const NOT_FOUND = 'Claim not found.';
const FINISHED = 'Finished claims cannot be changed.';
const RACE = 'The claim was changed by another request; reload it and try again.';

type Sortable = 'createdAt' | 'number' | 'occurrenceDate';

// ---------- Serialização ----------

const moneyOrNull = (value: DecimalValue | null) => (value === null ? null : toApi(value));

function toListItem(row: repo.ClaimListRow): ClaimListItem {
  return {
    id: row.id,
    number: row.number,
    insurerClaimNumber: row.insurerClaimNumber,
    status: row.status,
    policy: { id: row.policy.id, policyNumber: row.policy.policyNumber },
    client: row.client,
    policyItem: row.policyItem,
    occurrenceDate: formatDateOnly(row.occurrenceDate),
    reportedDate: formatDateOnly(row.reportedDate),
    claimedAmount: moneyOrNull(row.claimedAmount),
    approvedAmount: moneyOrNull(row.approvedAmount),
    paidAmount: moneyOrNull(row.paidAmount),
    createdAt: row.createdAt.toISOString(),
  };
}

async function toHistoryResponses(rows: repo.ClaimHistoryRow[]): Promise<ClaimHistoryResponse[]> {
  const ids = [...new Set(rows.map((row) => row.userId).filter((id): id is string => !!id))];
  const names = new Map(
    (await repo.findUserNames(basePrisma, ids)).map((user) => [user.id, user.name]),
  );
  return rows.map((row) => ({
    id: row.id,
    fromStatus: row.fromStatus,
    toStatus: row.toStatus,
    note: row.note,
    user:
      row.userId && names.has(row.userId) ? { id: row.userId, name: names.get(row.userId)! } : null,
    createdAt: row.createdAt.toISOString(),
  }));
}

async function toResponse(db: TenantClient, row: repo.ClaimDetailRow): Promise<ClaimResponse> {
  const summary = await repo.findAiSummary(db, row.id);
  return {
    ...toListItem(row),
    insurer: row.policy.insurer,
    line: row.policy.line,
    description: row.description,
    location: row.location,
    deductibleAmount: moneyOrNull(row.deductibleAmount),
    paidDate: row.paidDate ? formatDateOnly(row.paidDate) : null,
    deniedReason: row.deniedReason,
    closedAt: row.closedAt?.toISOString() ?? null,
    history: await toHistoryResponses(row.history),
    aiSummary: summary
      ? {
          status: summary.status,
          content: summary.content,
          error: summary.error,
          requestedAt: summary.requestedAt?.toISOString() ?? null,
          generatedAt: summary.generatedAt?.toISOString() ?? null,
        }
      : null,
    createdById: row.createdById,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function snapshot(row: repo.ClaimDetailRow): Record<string, unknown> {
  return {
    number: row.number,
    status: row.status,
    policyId: row.policyId,
    policyItemId: row.policyItem.id,
    occurrenceDate: formatDateOnly(row.occurrenceDate),
    reportedDate: formatDateOnly(row.reportedDate),
    description: row.description,
    location: row.location,
    insurerClaimNumber: row.insurerClaimNumber,
    claimedAmount: moneyOrNull(row.claimedAmount),
    approvedAmount: moneyOrNull(row.approvedAmount),
    deductibleAmount: moneyOrNull(row.deductibleAmount),
    paidAmount: moneyOrNull(row.paidAmount),
    paidDate: row.paidDate ? formatDateOnly(row.paidDate) : null,
    deniedReason: row.deniedReason,
  };
}

async function loadOrFail(db: TenantClient, ctx: RequestContext, id: string) {
  const row = await repo.findClaim(db, id, buildPortfolioScope(ctx));
  if (!row) throw new NotFoundError(NOT_FOUND);
  return row;
}

async function reload(db: TenantClient, id: string) {
  const row = await repo.findClaim(db, id, { kind: 'all' });
  if (!row) throw new NotFoundError(NOT_FOUND);
  return row;
}

// ---------- Consultas ----------

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & ClaimsFilter & { sort: Sort<Sortable> },
): Promise<Page<ClaimListItem>> {
  assertCan(ctx, 'claim', 'read');
  const [rows, total] = await repo.listClaims(
    getTenantPrisma(ctx),
    buildPortfolioScope(ctx),
    {
      q: query.q,
      status: query.status,
      policyId: query.policyId,
      clientId: query.clientId,
      occurrenceDateFrom: query.occurrenceDateFrom
        ? parseDateOnly(query.occurrenceDateFrom)
        : undefined,
      occurrenceDateTo: query.occurrenceDateTo ? parseDateOnly(query.occurrenceDateTo) : undefined,
    },
    query.sort,
    toSkipTake(query),
  );
  return buildPage(rows.map(toListItem), total, query);
}

export async function getById(ctx: RequestContext, id: string): Promise<ClaimResponse> {
  assertCan(ctx, 'claim', 'read');
  const db = getTenantPrisma(ctx);
  return toResponse(db, await loadOrFail(db, ctx, id));
}

/**
 * Validações das datas do sinistro (PRD, seção 8.10, itens 3 a 6), na abertura e na edição:
 * ocorrência dentro da vigência (vale também para EXPIRED e RENEWED), item coberto na data,
 * apólice cancelada só com ocorrência anterior ao cancelamento, e ocorrência ≤ comunicação ≤ hoje.
 */
function assertClaimDates(
  policy: NonNullable<Awaited<ReturnType<typeof repo.findPolicyForClaim>>>,
  item: NonNullable<Awaited<ReturnType<typeof repo.findPolicyItem>>>,
  occurrence: string,
  reported: string,
): void {
  if (
    occurrence < formatDateOnly(policy.startDate) ||
    occurrence > formatDateOnly(policy.endDate)
  ) {
    throw new ValidationError('The occurrence date is outside the policy term.');
  }
  if (
    occurrence < formatDateOnly(item.includedAt) ||
    (item.excludedAt && occurrence >= formatDateOnly(item.excludedAt))
  ) {
    throw new ValidationError('The item was not covered on the occurrence date.');
  }
  if (
    policy.status === 'CANCELLED' &&
    policy.cancellationDate &&
    occurrence >= formatDateOnly(policy.cancellationDate)
  ) {
    throw new ValidationError('The occurrence is after the policy cancellation.');
  }
  const today = todayInSaoPaulo();
  if (occurrence > today || reported < occurrence || reported > today) {
    throw new ValidationError('Invalid occurrence/report dates.');
  }
}

// ---------- Abertura (PRD, seção 8.10: 7 validações) ----------

export async function create(ctx: RequestContext, input: ClaimCreateBody): Promise<ClaimResponse> {
  assertCan(ctx, 'claim', 'create');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    // 1. Apólice da corretora e do escopo do usuário.
    const policy = await repo.findPolicyForClaim(tx, input.policyId, buildPortfolioScope(ctx));
    if (!policy) throw new NotFoundError('Policy not found.');

    // 2. O item é desta apólice.
    const item = await repo.findPolicyItem(tx, input.policyItemId);
    if (!item || item.policyId !== policy.id) {
      throw new ValidationError('The informed item does not belong to this policy.');
    }

    // 3 a 6. Datas: vigência, item coberto, cancelamento e ocorrência/comunicação até hoje.
    const occurrence = input.occurrenceDate;
    const reported = input.reportedDate ?? todayInSaoPaulo();
    assertClaimDates(policy, item, occurrence, reported);

    const number = await nextSequenceNumber(tx, ctx.brokerageId, 'SIN');
    const created = await repo.createClaim(tx, {
      number,
      policyId: policy.id,
      policyItemId: item.id,
      clientId: policy.clientId,
      status: 'REPORTED',
      occurrenceDate: parseDateOnly(occurrence),
      reportedDate: parseDateOnly(reported),
      description: input.description,
      location: input.location ?? null,
      claimedAmount: input.claimedAmount != null ? toApi(input.claimedAmount) : null,
      insurerClaimNumber: input.insurerClaimNumber ?? null,
      createdById: ctx.userId,
    });
    await repo.createHistory(tx, {
      claimId: created.id,
      fromStatus: null,
      toStatus: 'REPORTED',
      note: null,
      userId: ctx.userId,
    });

    const row = await reload(tx, created.id);
    await audit.record(tx, ctx, {
      action: 'claim.create',
      entityType: 'claim',
      entityId: row.id,
      after: snapshot(row),
    });
    return toResponse(tx, row);
  });
}

// ---------- Edição ----------

export async function update(
  ctx: RequestContext,
  id: string,
  input: ClaimUpdateBody,
): Promise<ClaimResponse> {
  assertCan(ctx, 'claim', 'update');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await loadOrFail(tx, ctx, id);
    if (CLAIM_FINAL_STATUSES.includes(before.status)) throw new ConflictError(FINISHED);

    // Datas: o conjunto final (o que veio + o que já estava) passa pelas validações da abertura.
    const datesChanged = input.occurrenceDate !== undefined || input.reportedDate !== undefined;
    if (datesChanged) {
      const occurrence = input.occurrenceDate ?? formatDateOnly(before.occurrenceDate);
      const reported = input.reportedDate ?? formatDateOnly(before.reportedDate);
      const policy = await repo.findPolicyForClaim(tx, before.policyId, { kind: 'all' });
      const item = await repo.findPolicyItem(tx, before.policyItem.id);
      if (!policy || !item) throw new NotFoundError('Policy not found.');
      assertClaimDates(policy, item, occurrence, reported);
      // O pagamento já registrado não pode ficar antes da nova ocorrência.
      if (before.paidDate && formatDateOnly(before.paidDate) < occurrence) {
        throw new ValidationError('The occurrence date cannot be after the payment date.');
      }
    }

    const ok = await repo.updateClaimIfStatus(tx, id, before.status, {
      occurrenceDate: input.occurrenceDate ? parseDateOnly(input.occurrenceDate) : undefined,
      reportedDate: input.reportedDate ? parseDateOnly(input.reportedDate) : undefined,
      description: input.description,
      location: input.location,
      claimedAmount:
        input.claimedAmount === undefined
          ? undefined
          : input.claimedAmount === null
            ? null
            : toApi(input.claimedAmount),
      insurerClaimNumber: input.insurerClaimNumber,
    });
    if (!ok) throw new ConflictError(RACE);

    const after = await reload(tx, id);
    await audit.record(tx, ctx, {
      action: 'claim.update',
      entityType: 'claim',
      entityId: id,
      before: snapshot(before),
      after: snapshot(after),
    });
    return toResponse(tx, after);
  });
}

// ---------- Status ----------

export async function changeStatus(
  ctx: RequestContext,
  id: string,
  input: ClaimStatusBody,
): Promise<ClaimResponse> {
  assertCan(ctx, 'claim', 'update');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await loadOrFail(tx, ctx, id);
    const from = before.status;
    if (!CLAIM_TRANSITIONS[from].includes(input.status)) {
      throw new ConflictError(`Invalid status transition: ${from} → ${input.status}.`);
    }

    const now = new Date();
    const data: Prisma.ClaimUncheckedUpdateManyInput = { status: input.status };
    switch (input.status) {
      case 'APPROVED':
        data.approvedAmount = toApi(input.approvedAmount);
        data.deductibleAmount =
          input.deductibleAmount != null ? toApi(input.deductibleAmount) : null;
        break;
      case 'PAID': {
        const approved = before.approvedAmount;
        if (approved === null || new D(input.paidAmount).gt(approved)) {
          throw new ValidationError(
            `The paid amount cannot exceed the approved amount (${moneyOrNull(approved) ?? '0.00'}).`,
          );
        }
        const occurrence = formatDateOnly(before.occurrenceDate);
        if (input.paidDate < occurrence || input.paidDate > todayInSaoPaulo()) {
          throw new ValidationError(
            `The payment date must be between the occurrence date (${occurrence}) and today.`,
          );
        }
        data.paidAmount = toApi(input.paidAmount);
        data.paidDate = parseDateOnly(input.paidDate);
        break;
      }
      case 'DENIED':
        data.deniedReason = input.deniedReason;
        break;
      case 'CLOSED':
      case 'WITHDRAWN':
        data.closedAt = now;
        break;
      case 'UNDER_ANALYSIS':
      case 'PENDING_DOCUMENTS':
        break;
    }

    if (!(await repo.updateClaimIfStatus(tx, id, from, data))) throw new ConflictError(RACE);
    await repo.createHistory(tx, {
      claimId: id,
      fromStatus: from,
      toStatus: input.status,
      note: input.note ?? null,
      userId: ctx.userId,
    });

    const after = await reload(tx, id);
    await audit.record(tx, ctx, {
      action: 'claim.status_change',
      entityType: 'claim',
      entityId: id,
      before: { status: from },
      after: {
        status: after.status,
        note: input.note ?? null,
        approvedAmount: moneyOrNull(after.approvedAmount),
        deductibleAmount: moneyOrNull(after.deductibleAmount),
        paidAmount: moneyOrNull(after.paidAmount),
        paidDate: after.paidDate ? formatDateOnly(after.paidDate) : null,
        deniedReason: after.deniedReason,
      },
    });
    return toResponse(tx, after);
  });
}

// ---------- Notas ----------

export async function addNote(
  ctx: RequestContext,
  id: string,
  input: ClaimNoteBody,
): Promise<ClaimHistoryResponse> {
  assertCan(ctx, 'claim', 'add-note');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    await loadOrFail(tx, ctx, id);
    const row = await repo.createHistory(tx, {
      claimId: id,
      fromStatus: null,
      toStatus: null,
      note: input.note,
      userId: ctx.userId,
    });
    await audit.record(tx, ctx, {
      action: 'claim.add_note',
      entityType: 'claim',
      entityId: id,
      after: { historyId: row.id },
    });
    const [response] = await toHistoryResponses([row]);
    return response!;
  });
}
