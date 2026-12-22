// Endossos (PRD, seção 8.9): criação, edição em rascunho, validação de `changes` por tipo, status e
// emissão (efeitos na apólice em uma transação, com a comissão de estorno da restituição, seção
// 8.12, C7). Sem Fastify.
import {
  ENDORSEMENT_CHANGES_SCHEMAS,
  type CoverageSelection,
  type EndorsementChanges,
  type EndorsementCreateBody,
  type EndorsementIssueBody,
  type EndorsementResponse,
  type EndorsementsFilter,
  type EndorsementStatusBody,
  type EndorsementType,
  type EndorsementUpdateBody,
} from '@brokia/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import { buildPortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { formatDateOnly, parseDateOnly, todayInSaoPaulo } from '../../shared/date/date.js';
import { isUniqueViolation } from '../../shared/db/prisma-errors.js';
import { getTenantPrisma, type TenantClient } from '../../shared/db/tenant-prisma.js';
import {
  ConflictError,
  NotFoundError,
  RequestValidationError,
  ValidationError,
} from '../../shared/errors/domain-errors.js';
import {
  buildPage,
  toSkipTake,
  type Page,
  type PaginationQuery,
} from '../../shared/http/pagination.js';
import { D, money, toApi, type DecimalValue } from '../../shared/money/money.js';
import {
  assertBasicIncluded,
  buildCoverage,
  buildCoverages,
} from '../proposals/coverage-selection.js';
import * as commissions from '../commissions/commissions.service.js';
import { planInstallments } from '../proposals/pricing.js';
import { findLineCoverages } from '../proposals/proposals.repository.js';
import * as repo from './endorsements.repository.js';

const NOT_FOUND = 'Endorsement not found.';
const POLICY_NOT_FOUND = 'Policy not found.';
const POLICY_NOT_ACTIVE = 'Only active policies can receive endorsements.';
const NOT_DRAFT = 'Only draft endorsements can be edited.';
const RACE = 'The endorsement was changed by another request; reload it and try again.';
const NUMBER_TAKEN = 'Endorsement number already registered for this policy.';

// ---------- Serialização ----------

function toResponse(row: repo.EndorsementRow): EndorsementResponse {
  return {
    id: row.id,
    policy: row.policy,
    number: row.number,
    insurerEndorsementNumber: row.insurerEndorsementNumber,
    type: row.type,
    status: row.status,
    description: row.description,
    effectiveDate: formatDateOnly(row.effectiveDate),
    requestedAt: row.requestedAt?.toISOString() ?? null,
    issueDate: row.issueDate ? formatDateOnly(row.issueDate) : null,
    premiumDelta: toApi(row.premiumDelta),
    iofDelta: toApi(row.iofDelta),
    totalDelta: toApi(row.totalDelta),
    installmentsCount: row.installmentsCount,
    firstDueDate: row.firstDueDate ? formatDateOnly(row.firstDueDate) : null,
    changes: row.changes as Record<string, unknown>,
    rejectionReason: row.rejectionReason,
    cancellationReason: row.cancellationReason,
    createdById: row.createdById,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function snapshot(row: repo.EndorsementRow): Record<string, unknown> {
  const { policy, createdAt, updatedAt, ...rest } = toResponse(row);
  void createdAt;
  void updatedAt;
  return { ...rest, policyId: policy.id };
}

async function loadOrFail(db: TenantClient, ctx: RequestContext, id: string) {
  const row = await repo.findEndorsement(db, id, buildPortfolioScope(ctx));
  if (!row) throw new NotFoundError(NOT_FOUND);
  return row;
}

async function reload(db: TenantClient, id: string) {
  const row = await repo.findEndorsement(db, id, { kind: 'all' });
  if (!row) throw new NotFoundError(NOT_FOUND);
  return row;
}

async function loadPolicy(db: TenantClient, ctx: RequestContext, policyId: string) {
  const policy = await repo.findPolicyForEndorsement(db, policyId, buildPortfolioScope(ctx));
  if (!policy) throw new NotFoundError(POLICY_NOT_FOUND);
  return policy;
}

/** `changes` gravado (JSON) ou enviado num PATCH, validado com o schema do tipo do endosso. */
function parseChanges(type: EndorsementType, raw: unknown, path = 'body.changes') {
  const result = ENDORSEMENT_CHANGES_SCHEMAS[type].safeParse(raw);
  if (!result.success) {
    throw new RequestValidationError(
      result.error.issues.map((issue) => ({
        path: [path, ...issue.path.map(String)].join('.'),
        message: issue.message,
      })),
    );
  }
  return { type, changes: result.data } as EndorsementChanges;
}

// ---------- Regras (PRD, seção 8.9) ----------

interface EndorsementDraft {
  effectiveDate: string;
  premiumDelta: string;
  installmentsCount: number | null;
  firstDueDate: string | null;
  spec: EndorsementChanges;
}

/** Efeito já validado, pronto para ser aplicado na emissão. */
type Effect =
  | { kind: 'none' }
  | {
      kind: 'include';
      coveredItemId: string;
      /** Item excluído antes que volta a valer (UNIQUE policyId + coveredItemId). */
      reactivateItemId: string | null;
      coverages: CoverageSelection[];
    }
  | { kind: 'exclude'; policyItemId: string }
  | { kind: 'coverages'; policyItemId: string; coverages: CoverageSelection[] };

interface Validated {
  iofDelta: string;
  totalDelta: string;
  installmentsCount: number | null;
  firstDueDate: string | null;
  effect: Effect;
}

function activeItem(policy: repo.EndorsementPolicy, policyItemId: string) {
  const item = policy.items.find((candidate) => candidate.id === policyItemId);
  if (!item) {
    throw new ValidationError('The informed item does not belong to this policy.', {
      policyItemId,
    });
  }
  if (item.status !== 'ACTIVE') {
    throw new ValidationError(`The item "${item.coveredItem.description}" is not active.`, {
      policyItemId,
    });
  }
  return item;
}

/** Valida tudo (criação, edição, solicitação e emissão) e prepara o efeito na apólice. */
async function validate(
  db: TenantClient,
  policy: repo.EndorsementPolicy,
  draft: EndorsementDraft,
): Promise<Validated> {
  if (policy.status !== 'ACTIVE') throw new ConflictError(POLICY_NOT_ACTIVE);

  const startDate = formatDateOnly(policy.startDate);
  const endDate = formatDateOnly(policy.endDate);
  if (draft.effectiveDate < startDate || draft.effectiveDate > endDate) {
    throw new ValidationError(
      `The effective date must be within the policy term (${startDate} to ${endDate}).`,
    );
  }

  // Valores: > 0 cobra (com parcelas), < 0 restitui, 0 sem efeito financeiro.
  const delta = new D(draft.premiumDelta);
  const { type } = draft.spec;
  if (type === 'CADASTRAL' && !delta.isZero()) {
    throw new ValidationError('Cadastral endorsements cannot change the premium (use 0).');
  }
  if (type === 'PREMIUM_ADJUSTMENT' && delta.isZero()) {
    throw new ValidationError('A premium adjustment needs a premium difference other than 0.');
  }
  let installmentsCount: number | null = null;
  let firstDueDate: string | null = null;
  if (delta.gt(0)) {
    if (!draft.installmentsCount || !draft.firstDueDate) {
      throw new ValidationError(
        'An additional charge needs the number of installments and the first due date.',
      );
    }
    installmentsCount = draft.installmentsCount;
    firstDueDate = draft.firstDueDate;
  }
  if (delta.lt(0)) {
    // Teto: prêmio líquido pago menos as restituições já emitidas por outros endossos.
    const paid = new D((await repo.paidNetAmount(db, policy.id)) ?? 0);
    const available = paid.plus((await repo.issuedRefunds(db, policy.id)) ?? 0);
    if (delta.abs().gt(available)) {
      throw new ValidationError(
        `The refund cannot exceed the paid net premium of the policy (${toApi(D.max(available, 0))} available).`,
      );
    }
  }

  const iof = money(delta.mul(new D(policy.line.iofRatePercent)).div(100));
  const values = {
    iofDelta: toApi(iof),
    totalDelta: toApi(delta.plus(iof)),
    installmentsCount,
    firstDueDate,
  };

  const spec = draft.spec;
  switch (spec.type) {
    case 'CADASTRAL':
    case 'PREMIUM_ADJUSTMENT':
      return { ...values, effect: { kind: 'none' } };

    case 'ITEM_INCLUSION': {
      const { coveredItemId } = spec.changes;
      const covered = await repo.findCoveredItemRef(db, coveredItemId);
      if (!covered || covered.clientId !== policy.clientId) {
        throw new ValidationError('The covered item does not belong to the policy client.', {
          coveredItemId,
        });
      }
      if (covered.status !== 'ACTIVE') {
        throw new ValidationError(`The covered item "${covered.description}" is inactive.`, {
          coveredItemId,
        });
      }
      const existing = policy.items.find((item) => item.coveredItemId === coveredItemId);
      if (existing?.status === 'ACTIVE') {
        throw new ValidationError(
          `The item "${covered.description}" is already active in the policy.`,
          {
            coveredItemId,
          },
        );
      }
      const catalog = await findLineCoverages(db, policy.lineId);
      return {
        ...values,
        effect: {
          kind: 'include',
          coveredItemId,
          reactivateItemId: existing?.id ?? null,
          coverages: buildCoverages(catalog, spec.changes.coverages, 'policy'),
        },
      };
    }

    case 'ITEM_EXCLUSION': {
      const item = activeItem(policy, spec.changes.policyItemId);
      const othersActive = policy.items.filter(
        (candidate) => candidate.status === 'ACTIVE' && candidate.id !== item.id,
      ).length;
      if (othersActive === 0) {
        throw new ValidationError('The policy must keep at least one active item.');
      }
      return { ...values, effect: { kind: 'exclude', policyItemId: item.id } };
    }

    case 'COVERAGE_CHANGE': {
      const item = activeItem(policy, spec.changes.policyItemId);
      const current = item.coverages as CoverageSelection[];
      const missing = spec.changes.remove.find(
        (coverageId) => !current.some((coverage) => coverage.coverageId === coverageId),
      );
      if (missing) {
        throw new ValidationError('The coverage to remove is not in the item.', {
          coverageId: missing,
        });
      }
      const catalog = await findLineCoverages(db, policy.lineId);
      const upserts = spec.changes.upsert.map((input) => buildCoverage(catalog, input, 'policy'));
      const result: CoverageSelection[] = current
        .filter((coverage) => !spec.changes.remove.includes(coverage.coverageId))
        .map(
          (coverage) =>
            upserts.find((candidate) => candidate.coverageId === coverage.coverageId) ?? coverage,
        );
      for (const upsert of upserts) {
        if (!result.some((coverage) => coverage.coverageId === upsert.coverageId)) {
          result.push(upsert);
        }
      }
      if (result.length === 0) {
        throw new ValidationError('The item must keep at least one coverage.');
      }
      assertBasicIncluded(catalog, new Set(result.map((coverage) => coverage.coverageId)));
      return { ...values, effect: { kind: 'coverages', policyItemId: item.id, coverages: result } };
    }
  }
}

function draftOf(row: repo.EndorsementRow): EndorsementDraft {
  return {
    effectiveDate: formatDateOnly(row.effectiveDate),
    premiumDelta: toApi(row.premiumDelta),
    installmentsCount: row.installmentsCount,
    firstDueDate: row.firstDueDate ? formatDateOnly(row.firstDueDate) : null,
    spec: parseChanges(row.type, row.changes, 'changes'),
  };
}

function storedValues(v: Validated) {
  return {
    iofDelta: v.iofDelta,
    totalDelta: v.totalDelta,
    installmentsCount: v.installmentsCount,
    firstDueDate: v.firstDueDate ? parseDateOnly(v.firstDueDate) : null,
  };
}

// ---------- Consultas ----------

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & EndorsementsFilter,
): Promise<Page<EndorsementResponse>> {
  assertCan(ctx, 'endorsement', 'read');
  const [rows, total] = await repo.listEndorsements(
    getTenantPrisma(ctx),
    buildPortfolioScope(ctx),
    {
      policyId: query.policyId,
      status: query.status,
      type: query.type,
      effectiveDateFrom: query.effectiveDateFrom
        ? parseDateOnly(query.effectiveDateFrom)
        : undefined,
      effectiveDateTo: query.effectiveDateTo ? parseDateOnly(query.effectiveDateTo) : undefined,
    },
    toSkipTake(query),
  );
  return buildPage(rows.map(toResponse), total, query);
}

export async function getById(ctx: RequestContext, id: string): Promise<EndorsementResponse> {
  assertCan(ctx, 'endorsement', 'read');
  return toResponse(await loadOrFail(getTenantPrisma(ctx), ctx, id));
}

// ---------- Criação e edição ----------

export async function create(
  ctx: RequestContext,
  input: EndorsementCreateBody,
): Promise<EndorsementResponse> {
  assertCan(ctx, 'endorsement', 'create');
  try {
    return await getTenantPrisma(ctx).$transaction(async (tx) => {
      const policy = await loadPolicy(tx, ctx, input.policyId);
      const premiumDelta = toApi(input.premiumDelta);
      const validated = await validate(tx, policy, {
        effectiveDate: input.effectiveDate,
        premiumDelta,
        installmentsCount: input.installmentsCount ?? null,
        firstDueDate: input.firstDueDate ?? null,
        spec: { type: input.type, changes: input.changes } as EndorsementChanges,
      });

      const created = await repo.createEndorsement(tx, {
        policyId: policy.id,
        number: await repo.nextNumber(tx, policy.id),
        type: input.type,
        status: 'DRAFT',
        description: input.description,
        effectiveDate: parseDateOnly(input.effectiveDate),
        premiumDelta,
        ...storedValues(validated),
        changes: input.changes as Prisma.InputJsonValue,
        createdById: ctx.userId,
      });

      const row = await reload(tx, created.id);
      await audit.record(tx, ctx, {
        action: 'endorsement.create',
        entityType: 'endorsement',
        entityId: row.id,
        after: snapshot(row),
      });
      return toResponse(row);
    });
  } catch (error) {
    // Duas criações simultâneas na mesma apólice disputam o mesmo número interno.
    if (isUniqueViolation(error)) throw new ConflictError(RACE);
    throw error;
  }
}

export async function update(
  ctx: RequestContext,
  id: string,
  input: EndorsementUpdateBody,
): Promise<EndorsementResponse> {
  assertCan(ctx, 'endorsement', 'update');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await loadOrFail(tx, ctx, id);
    if (before.status !== 'DRAFT') throw new ConflictError(NOT_DRAFT);
    const policy = await loadPolicy(tx, ctx, before.policyId);

    const current = draftOf(before);
    const spec =
      input.changes !== undefined ? parseChanges(before.type, input.changes) : current.spec;
    const draft: EndorsementDraft = {
      effectiveDate: input.effectiveDate ?? current.effectiveDate,
      premiumDelta:
        input.premiumDelta !== undefined ? toApi(input.premiumDelta) : current.premiumDelta,
      installmentsCount:
        input.installmentsCount !== undefined ? input.installmentsCount : current.installmentsCount,
      firstDueDate: input.firstDueDate !== undefined ? input.firstDueDate : current.firstDueDate,
      spec,
    };
    const validated = await validate(tx, policy, draft);

    const ok = await repo.updateEndorsementIfStatus(tx, id, ['DRAFT'], {
      description: input.description,
      effectiveDate: parseDateOnly(draft.effectiveDate),
      premiumDelta: draft.premiumDelta,
      ...storedValues(validated),
      changes: spec.changes as Prisma.InputJsonValue,
    });
    if (!ok) throw new ConflictError(NOT_DRAFT);

    const after = await reload(tx, id);
    await audit.record(tx, ctx, {
      action: 'endorsement.update',
      entityType: 'endorsement',
      entityId: id,
      before: snapshot(before),
      after: snapshot(after),
    });
    return toResponse(after);
  });
}

// ---------- Status ----------

export async function changeStatus(
  ctx: RequestContext,
  id: string,
  input: EndorsementStatusBody,
): Promise<EndorsementResponse> {
  assertCan(ctx, 'endorsement', 'update');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await loadOrFail(tx, ctx, id);
    const from = before.status;
    const allowed: Record<EndorsementStatusBody['status'], readonly string[]> = {
      REQUESTED: ['DRAFT'],
      REJECTED: ['DRAFT', 'REQUESTED'],
      CANCELLED: ['DRAFT', 'REQUESTED'],
    };
    if (!allowed[input.status].includes(from)) {
      throw new ConflictError(`Invalid status transition: ${from} → ${input.status}.`);
    }

    const data: Prisma.EndorsementUncheckedUpdateManyInput = { status: input.status };
    if (input.status === 'REQUESTED') {
      // Só se pede à seguradora o que ainda é válido na apólice.
      await validate(tx, await loadPolicy(tx, ctx, before.policyId), draftOf(before));
      data.requestedAt = new Date();
    } else if (input.status === 'REJECTED') {
      data.rejectionReason = input.reason;
    } else {
      data.cancellationReason = input.reason;
    }
    const ok = await repo.updateEndorsementIfStatus(tx, id, [from as 'DRAFT' | 'REQUESTED'], data);
    if (!ok) throw new ConflictError(RACE);

    const after = await reload(tx, id);
    await audit.record(tx, ctx, {
      action: 'endorsement.status_change',
      entityType: 'endorsement',
      entityId: id,
      before: { status: from },
      after: { status: after.status, reason: 'reason' in input ? input.reason : undefined },
    });
    return toResponse(after);
  });
}

// ---------- Emissão ----------

async function applyEffect(
  tx: TenantClient,
  endorsement: repo.EndorsementRow,
  effect: Effect,
  effectiveDate: Date,
) {
  switch (effect.kind) {
    case 'none':
      return;
    case 'include':
      if (effect.reactivateItemId) {
        const ok = await repo.updatePolicyItemIfStatus(tx, effect.reactivateItemId, 'EXCLUDED', {
          status: 'ACTIVE',
          coverages: effect.coverages as Prisma.InputJsonValue,
          includedAt: effectiveDate,
          excludedAt: null,
          includedByEndorsementId: endorsement.id,
          excludedByEndorsementId: null,
        });
        if (!ok) throw new ConflictError(RACE);
      } else {
        await repo.createPolicyItem(tx, {
          policyId: endorsement.policyId,
          coveredItemId: effect.coveredItemId,
          status: 'ACTIVE',
          coverages: effect.coverages as Prisma.InputJsonValue,
          includedAt: effectiveDate,
          includedByEndorsementId: endorsement.id,
        });
      }
      return;
    case 'exclude': {
      const ok = await repo.updatePolicyItemIfStatus(tx, effect.policyItemId, 'ACTIVE', {
        status: 'EXCLUDED',
        excludedAt: effectiveDate,
        excludedByEndorsementId: endorsement.id,
      });
      if (!ok || (await repo.countActiveItems(tx, endorsement.policyId)) === 0) {
        throw new ConflictError(RACE);
      }
      return;
    }
    case 'coverages': {
      const ok = await repo.updatePolicyItemIfStatus(tx, effect.policyItemId, 'ACTIVE', {
        coverages: effect.coverages as Prisma.InputJsonValue,
      });
      if (!ok) throw new ConflictError(RACE);
      return;
    }
  }
}

/** Parcelas da cobrança adicional: continuam a numeração da apólice ("Endosso N — i/n"). */
async function createInstallments(
  tx: TenantClient,
  endorsement: repo.EndorsementRow,
  premiumDelta: DecimalValue,
  validated: Validated,
) {
  if (!validated.installmentsCount || !validated.firstDueDate) return 0;
  const n = validated.installmentsCount;
  const base = await repo.maxInstallmentSequence(tx, endorsement.policyId);
  const plan = planInstallments({
    totalPremium: validated.totalDelta,
    netPremium: premiumDelta,
    installmentsCount: n,
    firstDueDate: validated.firstDueDate,
  });
  await tx.policyInstallment.createMany({
    data: plan.map((installment) => ({
      policyId: endorsement.policyId,
      endorsementId: endorsement.id,
      sequence: base + installment.sequence,
      label: `Endosso ${endorsement.number} — ${installment.sequence}/${n}`,
      dueDate: parseDateOnly(installment.dueDate),
      amount: installment.amount,
      netAmount: installment.netAmount,
      status: 'PENDING' as const,
    })) as Prisma.PolicyInstallmentCreateManyInput[],
  });
  return n;
}

export async function issue(
  ctx: RequestContext,
  id: string,
  input: EndorsementIssueBody,
): Promise<EndorsementResponse> {
  assertCan(ctx, 'endorsement', 'issue');
  try {
    return await getTenantPrisma(ctx).$transaction(
      async (tx) => {
        const before = await loadOrFail(tx, ctx, id);
        if (before.status !== 'DRAFT' && before.status !== 'REQUESTED') {
          throw new ConflictError('Only draft or requested endorsements can be issued.');
        }
        if (input.issueDate > todayInSaoPaulo()) {
          throw new ValidationError('The issue date cannot be in the future.');
        }
        // Trava a apólice: emissões e cancelamento da mesma apólice ficam em série.
        if (!(await repo.lockActivePolicy(tx, before.policyId))) {
          throw new ConflictError(POLICY_NOT_ACTIVE);
        }
        if (await repo.findByInsurerNumber(tx, before.policyId, input.insurerEndorsementNumber)) {
          throw new ConflictError(NUMBER_TAKEN);
        }

        // Revalida tudo com a apólice como está agora e aplica os efeitos.
        const policy = await loadPolicy(tx, ctx, before.policyId);
        const draft = draftOf(before);
        const validated = await validate(tx, policy, draft);
        await applyEffect(tx, before, validated.effect, parseDateOnly(draft.effectiveDate));
        const installments = await createInstallments(tx, before, draft.premiumDelta, validated);
        // C7: premiumDelta < 0 gera a comissão de estorno (sourceKey endorsement:<id>).
        const reversalId = await commissions.generateEndorsementReversal(tx, ctx, {
          policyId: before.policyId,
          endorsementId: id,
          premiumDelta: draft.premiumDelta,
          issueDate: input.issueDate,
        });

        const ok = await repo.updateEndorsementIfStatus(tx, id, ['DRAFT', 'REQUESTED'], {
          status: 'ISSUED',
          insurerEndorsementNumber: input.insurerEndorsementNumber,
          issueDate: parseDateOnly(input.issueDate),
          ...storedValues(validated),
        });
        if (!ok) throw new ConflictError(RACE);

        const after = await reload(tx, id);
        await audit.record(tx, ctx, {
          action: 'endorsement.issue',
          entityType: 'endorsement',
          entityId: id,
          before: { status: before.status },
          after: {
            status: after.status,
            policyId: after.policyId,
            insurerEndorsementNumber: after.insurerEndorsementNumber,
            issueDate: input.issueDate,
            type: after.type,
            premiumDelta: toApi(after.premiumDelta),
            totalDelta: toApi(after.totalDelta),
            installmentsCreated: installments,
            effect: validated.effect.kind,
            reversalCommissionId: reversalId,
          },
        });
        return toResponse(after);
      },
      { timeout: 20_000 },
    );
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError(NUMBER_TAKEN);
    throw error;
  }
}
