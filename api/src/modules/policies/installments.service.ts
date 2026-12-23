// Parcelas da apólice (PRD, seção 8.8.4): listagem, pagamento e desfazer pagamento. A comissão
// REGULAR e os repasses nascem na mesma transação do pagamento (seção 8.12, C1). Sem Fastify.
import type {
  InstallmentPayBody,
  InstallmentResponse,
  InstallmentRevertBody,
} from '@brokia/shared';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import { buildPortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import {
  formatDateBr,
  formatDateOnly,
  parseDateOnly,
  todayInSaoPaulo,
} from '../../shared/date/date.js';
import { getTenantPrisma, type TenantClient } from '../../shared/db/tenant-prisma.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/domain-errors.js';
import { toApi } from '../../shared/money/money.js';
import { publishNotifications } from '../../shared/notifications/notifications.publisher.js';
import {
  insertNotifications,
  type NewNotification,
} from '../notifications/notifications.service.js';
import { managerUserIds, memberUserIds, partnerUserIds } from '../notifications/recipients.js';
import * as commissions from '../commissions/commissions.service.js';
import * as repo from './policies.repository.js';

const INSTALLMENT_NOT_FOUND = 'Installment not found.';
const RACE = 'The installment was changed by another request; reload it and try again.';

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

/**
 * Parcelas de toda a carteira do usuário por status e vencimento (somente leitura; usada pelo
 * assistente de IA). Devolve no máximo `limit` linhas e o total encontrado.
 */
export async function search(
  ctx: RequestContext,
  query: {
    status?: InstallmentResponse['status'];
    dueDateFrom?: string;
    dueDateTo?: string;
    limit: number;
  },
): Promise<{
  total: number;
  data: (InstallmentResponse & {
    policyNumber: string;
    client: { id: string; name: string };
  })[];
}> {
  assertCan(ctx, 'installment', 'read');
  const db = getTenantPrisma(ctx);
  const scope = buildPortfolioScope(ctx);
  const filter: repo.InstallmentSearchFilter = {
    status: query.status,
    dueFrom: query.dueDateFrom ? parseDateOnly(query.dueDateFrom) : undefined,
    dueTo: query.dueDateTo ? parseDateOnly(query.dueDateTo) : undefined,
  };
  const [total, rows] = await Promise.all([
    repo.countInstallments(db, scope, filter),
    repo.searchInstallments(db, scope, filter, query.limit),
  ]);
  return {
    total,
    data: rows.map((row) => ({
      ...toResponse(row),
      policyNumber: row.policy.policyNumber,
      client: row.policy.client,
    })),
  };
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
    // Comissão REGULAR e repasses na mesma transação (PRD, seção 8.12, C1). O pagamento condicional
    // acima já impede pagar duas vezes; o `sourceKey` garante a idempotência da comissão (C12).
    const commission = await commissions.generateForInstallment(tx, ctx, {
      id: installmentId,
      policyId,
      netAmount: before.netAmount,
      paidAt: input.paidAt,
    });

    const after = await loadInstallment(tx, policyId, installmentId);
    await audit.record(tx, ctx, {
      action: 'installment.pay',
      entityType: 'policy_installment',
      entityId: installmentId,
      before: { status: before.status, paidAt: null },
      after: {
        status: after.status,
        paidAt: input.paidAt,
        policyId,
        label: after.label,
        commissionId: commission.id,
      },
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

    // C8: só com a comissão da parcela ainda PENDING (comissão → CANCELLED, repasses → REVERSED);
    // liquidada → 409.
    const commissionId = await commissions.cancelForInstallment(
      tx,
      ctx,
      installmentId,
      input.reason,
    );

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
        commissionId,
      },
      after: { status: after.status, paidAt: null, reason: input.reason, policyId },
    });
    return toResponse(after);
  });
}

/**
 * Parcelas `PENDING` vencidas → `OVERDUE`, sem avisos (auditadas como no job). Usado pelo seed.
 * Idempotente.
 */
export async function markOverdue(
  ctx: RequestContext,
  today: string = todayInSaoPaulo(),
): Promise<Array<{ id: string; policyId: string }>> {
  assertCan(ctx, 'installment', 'pay');
  return getTenantPrisma(ctx).$transaction(
    async (tx) => {
      const rows = await repo.markOverdue(tx, parseDateOnly(today));
      for (const row of rows) {
        await audit.record(tx, ctx, {
          action: 'installment.mark_overdue',
          entityType: 'policy_installment',
          entityId: row.id,
          before: { status: 'PENDING' },
          after: { status: 'OVERDUE', policyId: row.policyId },
        });
      }
      return rows;
    },
    { timeout: 60_000 },
  );
}

/**
 * Job diário `installments.mark-overdue` (PRD, seções 8.8.4 e 10.3): marca as vencidas e, na mesma
 * transação, avisa o usuário do produtor da apólice e os gestores (owner/admin/manager), com
 * `dedupeKey = installment-overdue:<id>`. Rodar de novo não marca nem avisa nada em dobro. As
 * notificações são publicadas depois do commit.
 */
export async function markOverdueAndNotify(
  ctx: RequestContext,
  today: string = todayInSaoPaulo(),
): Promise<{ marked: number; notified: number }> {
  assertCan(ctx, 'installment', 'pay');
  const managers = await managerUserIds(ctx.brokerageId);
  const { marked, events } = await getTenantPrisma(ctx).$transaction(
    async (tx) => {
      const rows = await repo.markOverdue(tx, parseDateOnly(today));
      if (rows.length === 0) return { marked: 0, events: [] };
      const details = await repo.findOverdueDetails(
        tx,
        rows.map((row) => row.id),
      );
      const producers = await partnerUserIds(
        tx,
        details.map((row) => row.policy.producerId),
      );
      const members = await memberUserIds(ctx.brokerageId, [...producers.values()]);

      const notifications: NewNotification[] = [];
      for (const row of details) {
        const recipients = new Set(managers);
        const producerUser = row.policy.producerId
          ? producers.get(row.policy.producerId)
          : undefined;
        if (producerUser && members.has(producerUser)) recipients.add(producerUser);
        for (const userId of recipients) {
          notifications.push({
            userId,
            type: 'INSTALLMENT_OVERDUE',
            title: 'Parcela vencida',
            body: `A parcela ${row.label} da apólice ${row.policy.policyNumber} (${row.policy.client.name}) venceu em ${formatDateBr(formatDateOnly(row.dueDate))}.`,
            link: `/policies/${row.policy.id}`,
            dedupeKey: `installment-overdue:${row.id}`,
          });
        }
        await audit.record(tx, ctx, {
          action: 'installment.mark_overdue',
          entityType: 'policy_installment',
          entityId: row.id,
          before: { status: 'PENDING' },
          after: { status: 'OVERDUE', policyId: row.policy.id, label: row.label },
        });
      }
      return {
        marked: rows.length,
        events: await insertNotifications(tx, ctx.brokerageId, notifications),
      };
    },
    { timeout: 60_000 },
  );
  await publishNotifications(events);
  return { marked, notified: events.length };
}
