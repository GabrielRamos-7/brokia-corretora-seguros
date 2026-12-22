// Parcelas da apólice (PRD, seção 8.8.4): listagem, pagamento e desfazer pagamento. A comissão
// REGULAR nasce na mesma transação do pagamento a partir da Sprint 13. Sem Fastify.
import type {
  InstallmentPayBody,
  InstallmentResponse,
  InstallmentRevertBody,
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
import { toApi } from '../../shared/money/money.js';
import * as repo from './policies.repository.js';

const INSTALLMENT_NOT_FOUND = 'Installment not found.';
const RACE = 'The installment was changed by another request; reload it and try again.';
const SETTLED =
  'The commission of this installment has already been settled; register a refund endorsement or cancel the policy.';

function toResponse(row: repo.InstallmentRow): InstallmentResponse {
  return {
    id: row.id,
    policyId: row.policyId,
    endorsementId: row.endorsementId,
    sequence: row.sequence,
    label: row.label,
    dueDate: formatDateOnly(row.dueDate),
    amount: toApi(row.amount),
    netAmount: toApi(row.netAmount),
    status: row.status,
    paidAt: row.paidAt ? formatDateOnly(row.paidAt) : null,
    paidById: row.paidById,
    commissionId: row.commissions[0]?.id ?? null,
  };
}

async function loadPolicy(db: TenantClient, ctx: RequestContext, policyId: string) {
  const policy = await repo.findPolicy(db, policyId, buildPortfolioScope(ctx));
  if (!policy) throw new NotFoundError('Policy not found.');
  return policy;
}

async function loadInstallment(db: TenantClient, policyId: string, installmentId: string) {
  const row = await repo.findInstallment(db, policyId, installmentId);
  if (!row) throw new NotFoundError(INSTALLMENT_NOT_FOUND);
  return row;
}

export async function list(ctx: RequestContext, policyId: string): Promise<InstallmentResponse[]> {
  assertCan(ctx, 'installment', 'read');
  const db = getTenantPrisma(ctx);
  await loadPolicy(db, ctx, policyId);
  return (await repo.listInstallments(db, policyId)).map(toResponse);
}

export async function pay(
  ctx: RequestContext,
  policyId: string,
  installmentId: string,
  input: InstallmentPayBody,
): Promise<InstallmentResponse> {
  assertCan(ctx, 'installment', 'pay');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const policy = await loadPolicy(tx, ctx, policyId);
    if (policy.status === 'CANCELLED') {
      throw new ConflictError('The policy is cancelled; its installments cannot be paid.');
    }
    const before = await loadInstallment(tx, policyId, installmentId);
    if (before.status !== 'PENDING' && before.status !== 'OVERDUE') {
      throw new ConflictError('Only pending or overdue installments can be paid.');
    }
    if (input.paidAt > todayInSaoPaulo()) {
      throw new ValidationError('The payment date cannot be in the future.');
    }

    const ok = await repo.updateInstallmentIfStatus(tx, installmentId, ['PENDING', 'OVERDUE'], {
      status: 'PAID',
      paidAt: parseDateOnly(input.paidAt),
      paidById: ctx.userId,
    });
    if (!ok) throw new ConflictError(RACE);
    // Comissão REGULAR e repasses na mesma transação (PRD, seção 8.12, C1): Sprint 13.

    const after = await loadInstallment(tx, policyId, installmentId);
    await audit.record(tx, ctx, {
      action: 'installment.pay',
      entityType: 'policy_installment',
      entityId: installmentId,
      before: { status: before.status, paidAt: null },
      after: { status: after.status, paidAt: input.paidAt, policyId, label: after.label },
    });
    return toResponse(after);
  });
}

export async function revertPayment(
  ctx: RequestContext,
  policyId: string,
  installmentId: string,
  input: InstallmentRevertBody,
): Promise<InstallmentResponse> {
  assertCan(ctx, 'installment', 'pay');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const policy = await loadPolicy(tx, ctx, policyId);
    if (policy.status === 'CANCELLED') {
      throw new ConflictError('The policy is cancelled; its payments cannot be reverted.');
    }
    const before = await loadInstallment(tx, policyId, installmentId);
    if (before.status !== 'PAID')
      throw new ConflictError('Only paid installments can be reverted.');

    // Só com a comissão da parcela ainda PENDING: comissão → CANCELLED, repasses → REVERSED.
    const commission = before.commissions[0];
    if (commission?.status === 'SETTLED') throw new ConflictError(SETTLED);
    if (commission && !(await repo.cancelPendingCommission(tx, commission.id, input.reason))) {
      throw new ConflictError(SETTLED);
    }

    const dueDate = formatDateOnly(before.dueDate);
    const status = dueDate >= todayInSaoPaulo() ? 'PENDING' : 'OVERDUE';
    const ok = await repo.updateInstallmentIfStatus(tx, installmentId, ['PAID'], {
      status,
      paidAt: null,
      paidById: null,
    });
    if (!ok) throw new ConflictError(RACE);

    const after = await loadInstallment(tx, policyId, installmentId);
    await audit.record(tx, ctx, {
      action: 'installment.revert_payment',
      entityType: 'policy_installment',
      entityId: installmentId,
      before: {
        status: before.status,
        paidAt: before.paidAt,
        commissionId: commission?.id ?? null,
      },
      after: { status: after.status, paidAt: null, reason: input.reason, policyId },
    });
    return toResponse(after);
  });
}

/**
 * Parcelas `PENDING` vencidas → `OVERDUE`. Usado pelo job diário `installments.mark-overdue`
 * (ligado ao worker, com as notificações, na Sprint 11) e pelo seed. Idempotente.
 */
export async function markOverdue(
  ctx: RequestContext,
  today: string = todayInSaoPaulo(),
): Promise<Array<{ id: string; policyId: string }>> {
  assertCan(ctx, 'installment', 'pay');
  return repo.markOverdue(getTenantPrisma(ctx), parseDateOnly(today));
}
