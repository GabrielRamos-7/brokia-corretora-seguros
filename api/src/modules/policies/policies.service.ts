// Apólices (PRD, seção 8.8): geração a partir da proposta (fluxo de referência da seção 5.3),
// consulta, observações e cancelamento. Sem Fastify.
import type {
  CoverageSelection,
  CreatePolicyFromProposalBody,
  PoliciesFilter,
  PolicyCancelBody,
  PolicyListItem,
  PolicyResponse,
  PolicyUpdateBody,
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
  ValidationError,
} from '../../shared/errors/domain-errors.js';
import {
  buildPage,
  toSkipTake,
  type Page,
  type PaginationQuery,
  type Sort,
} from '../../shared/http/pagination.js';
import { D, toApi } from '../../shared/money/money.js';
import { sharesWithinLimit } from '../commissions/commission-calc.js';
import * as commissions from '../commissions/commissions.service.js';
import { planInstallments } from '../proposals/pricing.js';
import * as proposalsRepo from '../proposals/proposals.repository.js';
import * as repo from './policies.repository.js';

const NOT_FOUND = 'Policy not found.';
const ONLY_APPROVED = 'Only approved proposals can generate a policy.';
const NUMBER_TAKEN = 'Policy number already registered in this brokerage.';

type Sortable = 'createdAt' | 'policyNumber' | 'startDate' | 'endDate' | 'totalPremium';

// ---------- Serialização ----------

function toListItem(row: repo.PolicyListRow): PolicyListItem {
  return {
    id: row.id,
    policyNumber: row.policyNumber,
    status: row.status,
    client: row.client,
    insurer: row.insurer,
    line: row.line,
    agent: row.agent,
    producer: row.producer,
    issueDate: formatDateOnly(row.issueDate),
    startDate: formatDateOnly(row.startDate),
    endDate: formatDateOnly(row.endDate),
    netPremium: toApi(row.netPremium),
    totalPremium: toApi(row.totalPremium),
    installmentsCount: row.installmentsCount,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function toResponse(
  db: TenantClient,
  row: repo.PolicyDetailRow,
): Promise<PolicyResponse> {
  // Sequencial: `db` pode ser uma transação (uma conexão só).
  const delta = await repo.issuedEndorsementsDelta(db, row.id);
  const summary = await repo.findAiSummary(db, row.id);
  return {
    ...toListItem(row),
    proposal: { id: row.proposal.id, number: row.proposal.number },
    policyFee: toApi(row.policyFee),
    iofAmount: toApi(row.iofAmount),
    currentNetPremium: toApi(new D(row.netPremium).plus(delta ?? 0)),
    paymentMethod: row.paymentMethod,
    commissionRatePercent: toApi(row.commissionRatePercent),
    agentSharePercent: toApi(row.agentSharePercent),
    producerSharePercent: toApi(row.producerSharePercent),
    cancellationDate: row.cancellationDate ? formatDateOnly(row.cancellationDate) : null,
    cancellationReason: row.cancellationReason,
    refundNetPremium: row.refundNetPremium === null ? null : toApi(row.refundNetPremium),
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    notes: row.notes,
    items: row.items.map((item) => ({
      id: item.id,
      coveredItem: item.coveredItem,
      status: item.status,
      coverages: item.coverages as CoverageSelection[],
      includedAt: formatDateOnly(item.includedAt),
      excludedAt: item.excludedAt ? formatDateOnly(item.excludedAt) : null,
      includedByEndorsementId: item.includedByEndorsementId,
      excludedByEndorsementId: item.excludedByEndorsementId,
    })),
    renewal: row.renewal
      ? {
          id: row.renewal.id,
          status: row.renewal.status,
          dueDate: formatDateOnly(row.renewal.dueDate),
          newPolicy: row.renewal.proposal?.policy ?? null,
        }
      : null,
    previousPolicy: row.proposal.renewal?.previousPolicy ?? null,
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

async function loadOrFail(db: TenantClient, ctx: RequestContext, id: string) {
  const row = await repo.findPolicy(db, id, buildPortfolioScope(ctx));
  if (!row) throw new NotFoundError(NOT_FOUND);
  return row;
}

async function reload(db: TenantClient, id: string) {
  const row = await repo.findPolicy(db, id, { kind: 'all' });
  if (!row) throw new NotFoundError(NOT_FOUND);
  return row;
}

// ---------- Consultas ----------

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & PoliciesFilter & { sort: Sort<Sortable> },
): Promise<Page<PolicyListItem>> {
  assertCan(ctx, 'policy', 'read');
  const [rows, total] = await repo.listPolicies(
    getTenantPrisma(ctx),
    buildPortfolioScope(ctx),
    {
      q: query.q,
      status: query.status,
      clientId: query.clientId,
      insurerId: query.insurerId,
      lineId: query.lineId,
      producerId: query.producerId,
      agentId: query.agentId,
      endDateFrom: query.endDateFrom ? parseDateOnly(query.endDateFrom) : undefined,
      endDateTo: query.endDateTo ? parseDateOnly(query.endDateTo) : undefined,
    },
    query.sort,
    toSkipTake(query),
  );
  return buildPage(rows.map(toListItem), total, query);
}

export async function getById(ctx: RequestContext, id: string): Promise<PolicyResponse> {
  assertCan(ctx, 'policy', 'read');
  const db = getTenantPrisma(ctx);
  return toResponse(db, await loadOrFail(db, ctx, id));
}

// ---------- Geração a partir da proposta (PRD, seções 5.3 e 8.8.1) ----------

export async function createFromProposal(
  ctx: RequestContext,
  input: CreatePolicyFromProposalBody & { proposalId: string },
): Promise<{ policy: PolicyResponse; created: boolean }> {
  assertCan(ctx, 'policy', 'create');
  const db = getTenantPrisma(ctx);
  const scopeWhere = proposalsRepo.visibleProposalWhere(buildPortfolioScope(ctx));

  try {
    return await db.$transaction(
      async (tx) => {
        const proposal = await repo.findProposalForConversion(tx, input.proposalId, scopeWhere);
        if (!proposal) throw new NotFoundError('Proposal not found.');

        // Idempotência: proposta já convertida devolve a apólice existente (body ignorado).
        if (proposal.status === 'CONVERTED') {
          const existing = await repo.findByProposalId(tx, proposal.id);
          if (existing) return { policy: await toResponse(tx, existing), created: false };
        }
        if (proposal.status !== 'APPROVED') throw new ConflictError(ONLY_APPROVED);

        const today = todayInSaoPaulo();
        if (input.issueDate > today) {
          throw new ValidationError('The issue date cannot be in the future.');
        }
        if (await repo.findByNumber(tx, input.policyNumber)) throw new ConflictError(NUMBER_TAKEN);

        // Revalidação: itens e soma dos repasses (cliente, seguradora e ramo existem pelas FKs).
        if (proposal.items.length === 0) {
          throw new ValidationError('The proposal has no items to copy to the policy.');
        }
        // C4: agente + produtor ≤ 100% (também nos cadastros, na proposta e por CHECK no banco).
        if (!sharesWithinLimit(proposal.agentSharePercent, proposal.producerSharePercent)) {
          throw new ValidationError('The agent and producer shares add up to more than 100%.');
        }

        const endDate = formatDateOnly(proposal.endDate);
        const created = await repo.createPolicy(tx, {
          policyNumber: input.policyNumber,
          proposalId: proposal.id,
          clientId: proposal.clientId,
          insurerId: proposal.insurerId,
          lineId: proposal.lineId,
          agentId: proposal.agentId,
          producerId: proposal.producerId,
          status: endDate < today ? 'EXPIRED' : 'ACTIVE',
          issueDate: parseDateOnly(input.issueDate),
          startDate: proposal.startDate,
          endDate: proposal.endDate,
          netPremium: proposal.netPremium,
          policyFee: proposal.policyFee,
          iofAmount: proposal.iofAmount,
          totalPremium: proposal.totalPremium,
          installmentsCount: proposal.installmentsCount,
          paymentMethod: proposal.paymentMethod,
          // Percentuais congelados na apólice (PRD, seção 8.12, C3).
          commissionRatePercent: proposal.commissionRatePercent,
          agentSharePercent: proposal.agentSharePercent,
          producerSharePercent: proposal.producerSharePercent,
          createdById: ctx.userId,
        });

        await repo.createItemsAndCoverages(
          tx,
          proposal.items.map((item) => ({
            policyId: created.id,
            coveredItemId: item.coveredItemId,
            status: 'ACTIVE' as const,
            coverages: item.coverages as Prisma.InputJsonValue,
            includedAt: proposal.startDate,
          })),
        );

        const n = proposal.installmentsCount;
        const plan = planInstallments({
          totalPremium: proposal.totalPremium,
          netPremium: proposal.netPremium,
          installmentsCount: n,
          firstDueDate: formatDateOnly(proposal.firstDueDate),
        });
        await repo.createInstallments(
          tx,
          plan.map((installment) => ({
            policyId: created.id,
            sequence: installment.sequence,
            label: `${installment.sequence}/${n}`,
            dueDate: parseDateOnly(installment.dueDate),
            amount: installment.amount,
            netAmount: installment.netAmount,
            status: 'PENDING' as const,
          })),
        );

        if (!(await proposalsRepo.markConverted(tx, proposal.id))) {
          throw new ConflictError(ONLY_APPROVED);
        }
        const renewal = proposal.renewalId
          ? await repo.completeRenewal(tx, proposal.renewalId)
          : null;
        const dealWon = proposal.dealId ? await repo.markDealWon(tx, proposal.dealId) : false;

        const row = await reload(tx, created.id);
        await audit.record(tx, ctx, {
          action: 'policy.create_from_proposal',
          entityType: 'policy',
          entityId: row.id,
          after: {
            policyNumber: row.policyNumber,
            proposalId: proposal.id,
            proposalNumber: proposal.number,
            status: row.status,
            issueDate: input.issueDate,
            totalPremium: toApi(row.totalPremium),
            installmentsCount: n,
            itemsCount: proposal.items.length,
            renewalId: renewal?.id ?? null,
            previousPolicyId: renewal?.previousPolicyId ?? null,
            dealId: dealWon ? proposal.dealId : null,
          },
        });
        return { policy: await toResponse(tx, row), created: true };
      },
      { timeout: 20_000 },
    );
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    // Corrida: o UNIQUE(proposal_id) faz a 2ª transação falhar; relê a apólice e responde 200.
    const existing = await repo.findByProposalId(db, input.proposalId);
    if (existing) return { policy: await toResponse(db, existing), created: false };
    throw new ConflictError(NUMBER_TAKEN);
  }
}

// ---------- Observações ----------

export async function update(
  ctx: RequestContext,
  id: string,
  input: PolicyUpdateBody,
): Promise<PolicyResponse> {
  assertCan(ctx, 'policy', 'update');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await loadOrFail(tx, ctx, id);
    await repo.updatePolicy(tx, id, { notes: input.notes ?? null });
    const after = await reload(tx, id);
    await audit.record(tx, ctx, {
      action: 'policy.update',
      entityType: 'policy',
      entityId: id,
      before: { notes: before.notes },
      after: { notes: after.notes },
    });
    return toResponse(tx, after);
  });
}

// ---------- Cancelamento (PRD, seção 8.8.3) ----------

export async function cancel(
  ctx: RequestContext,
  id: string,
  input: PolicyCancelBody,
): Promise<PolicyResponse> {
  assertCan(ctx, 'policy', 'cancel');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await loadOrFail(tx, ctx, id);
    if (before.status !== 'ACTIVE')
      throw new ConflictError('Only active policies can be cancelled.');

    const startDate = formatDateOnly(before.startDate);
    const endDate = formatDateOnly(before.endDate);
    if (input.cancellationDate < startDate || input.cancellationDate > endDate) {
      throw new ValidationError(
        `The cancellation date must be within the policy term (${startDate} to ${endDate}).`,
      );
    }
    const paid = new D((await repo.paidNetAmount(tx, id)) ?? 0);
    if (new D(input.refundNetPremium).gt(paid)) {
      throw new ValidationError(
        `The refund cannot exceed the net premium of the paid installments (${toApi(paid)}).`,
      );
    }

    const ok = await repo.updatePolicyIfStatus(tx, id, 'ACTIVE', {
      status: 'CANCELLED',
      cancelledAt: new Date(),
      cancellationDate: parseDateOnly(input.cancellationDate),
      cancellationReason: input.reason,
      refundNetPremium: toApi(input.refundNetPremium),
    });
    if (!ok) throw new ConflictError('Only active policies can be cancelled.');

    const installments = await repo.cancelOpenInstallments(tx, id);
    const endorsements = await repo.cancelOpenEndorsements(tx, id, input.reason);
    const renewal = await repo.findOpenRenewal(tx, id);
    if (renewal) {
      await repo.cancelRenewal(tx, renewal.id);
      if (renewal.proposal?.status === 'DRAFT') {
        await repo.cancelDraftProposal(tx, renewal.proposal.id, input.reason);
      }
    }
    // C6: estorno da comissão sobre a restituição (refundNetPremium > 0).
    const reversalId = await commissions.generateCancellationReversal(tx, ctx, {
      policyId: id,
      refundNetPremium: input.refundNetPremium,
      cancellationDate: input.cancellationDate,
    });

    const after = await reload(tx, id);
    await audit.record(tx, ctx, {
      action: 'policy.cancel',
      entityType: 'policy',
      entityId: id,
      before: { status: before.status },
      after: {
        status: after.status,
        cancellationDate: input.cancellationDate,
        reason: input.reason,
        refundNetPremium: toApi(input.refundNetPremium),
        cancelledInstallments: installments.count,
        cancelledEndorsements: endorsements.count,
        cancelledRenewalId: renewal?.id ?? null,
        reversalCommissionId: reversalId,
      },
    });
    return toResponse(tx, after);
  });
}

// ---------- Expiração (job diário `policies.expire`) ----------

/** `ACTIVE` com `endDate < hoje` → `EXPIRED`. Idempotente: `updateMany` condicional por status. */
export async function expireDue(
  ctx: RequestContext,
  today: string = todayInSaoPaulo(),
): Promise<number> {
  assertCan(ctx, 'policy', 'cancel');
  return getTenantPrisma(ctx).$transaction(
    async (tx) => {
      const rows = await repo.expireDue(tx, parseDateOnly(today));
      for (const row of rows) {
        await audit.record(tx, ctx, {
          action: 'policy.expire',
          entityType: 'policy',
          entityId: row.id,
          before: { status: 'ACTIVE' },
          after: { status: 'EXPIRED', policyNumber: row.policyNumber },
        });
      }
      return rows.length;
    },
    { timeout: 60_000 },
  );
}
