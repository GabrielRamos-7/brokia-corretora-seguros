// Renovações (PRD, seção 8.11): criação manual e pelo job `renewals.scan`, atribuição (com e-mail
// `renewal-assigned`), proposta de renovação e "perdida". A conclusão (RENEWED) acontece na geração
// da apólice (policies.service.createFromProposal). Sem Fastify.
import {
  isTenantRole,
  type ProposalResponse,
  type RenewalLostBody,
  type RenewalResponse,
  type RenewalsFilter,
  type RenewalStartProposalBody,
  type RenewalUpdateBody,
} from '@brokia/shared';
import { env } from '../../core/config/env.js';
import { createLogger } from '../../core/logger.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import { buildPortfolioScope, type PortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import {
  addDays,
  addMonths,
  daysBetween,
  formatDateBr,
  formatDateOnly,
  parseDateOnly,
  todayInSaoPaulo,
} from '../../shared/date/date.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import { isUniqueViolation } from '../../shared/db/prisma-errors.js';
import { getTenantPrisma, type TenantClient } from '../../shared/db/tenant-prisma.js';
import { enqueueEmail } from '../../shared/email/email.service.js';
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
import {
  publishNotifications,
  type NotificationEvent,
} from '../../shared/notifications/notifications.publisher.js';
import { D, toApi } from '../../shared/money/money.js';
import { nextSequenceNumber } from '../../shared/sequences/sequences.js';
import {
  insertNotifications,
  type NewNotification,
} from '../notifications/notifications.service.js';
import { managerUserIds, memberUserIds, partnerUserIds } from '../notifications/recipients.js';
import { calculatePricing } from '../proposals/pricing.js';
import * as proposalsRepo from '../proposals/proposals.repository.js';
import * as proposalsService from '../proposals/proposals.service.js';
import * as repo from './renewals.repository.js';

const NOT_FOUND = 'Renewal not found.';
const NOT_OPEN = 'Only pending or in-progress renewals can be changed.';
const RACE = 'The renewal was changed by another request; reload it and try again.';
const ALREADY_EXISTS = 'This policy already has a renewal.';
const PROPOSAL_IN_PROGRESS = 'The renewal already has a proposal in progress.';

const log = createLogger('api').child({ component: 'renewals' });

type Sortable = 'dueDate' | 'createdAt';

// ---------- Serialização ----------

async function toResponses(rows: repo.RenewalRow[]): Promise<RenewalResponse[]> {
  const ids = rows.map((row) => row.assignedToUserId).filter((id): id is string => !!id);
  const names = new Map(
    (await repo.findUserNames(basePrisma, ids)).map((user) => [user.id, user.name]),
  );
  const today = todayInSaoPaulo();
  return rows.map((row) => {
    const policy = row.previousPolicy;
    const dueDate = formatDateOnly(row.dueDate);
    return {
      id: row.id,
      status: row.status,
      dueDate,
      daysUntilDue: daysBetween(today, dueDate),
      previousPolicy: {
        id: policy.id,
        policyNumber: policy.policyNumber,
        status: policy.status,
        startDate: formatDateOnly(policy.startDate),
        endDate: formatDateOnly(policy.endDate),
        netPremium: toApi(policy.netPremium),
        totalPremium: toApi(policy.totalPremium),
        client: policy.client,
        insurer: policy.insurer,
        line: policy.line,
        agent: policy.agent,
        producer: policy.producer,
      },
      assignedTo:
        row.assignedToUserId && names.has(row.assignedToUserId)
          ? { id: row.assignedToUserId, name: names.get(row.assignedToUserId)! }
          : null,
      proposal: row.proposal
        ? { id: row.proposal.id, number: row.proposal.number, status: row.proposal.status }
        : null,
      newPolicy: row.proposal?.policy ?? null,
      lostReason: row.lostReason,
      notes: row.notes,
      createdById: row.createdById,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });
}

async function toResponse(row: repo.RenewalRow): Promise<RenewalResponse> {
  return (await toResponses([row]))[0]!;
}

function snapshot(row: repo.RenewalRow): Record<string, unknown> {
  return {
    status: row.status,
    previousPolicyId: row.previousPolicyId,
    dueDate: formatDateOnly(row.dueDate),
    assignedToUserId: row.assignedToUserId,
    proposalId: row.proposal?.id ?? null,
    lostReason: row.lostReason,
    notes: row.notes,
  };
}

async function loadOrFail(db: TenantClient, ctx: RequestContext, id: string) {
  const row = await repo.findRenewal(db, id, buildPortfolioScope(ctx));
  if (!row) throw new NotFoundError(NOT_FOUND);
  return row;
}

async function reload(db: TenantClient, id: string) {
  const row = await repo.findRenewal(db, id, { kind: 'all' });
  if (!row) throw new NotFoundError(NOT_FOUND);
  return row;
}

const isOpen = (status: repo.RenewalRow['status']) =>
  status === 'PENDING' || status === 'IN_PROGRESS';

// ---------- Consultas ----------

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & RenewalsFilter & { sort: Sort<Sortable> },
): Promise<Page<RenewalResponse>> {
  assertCan(ctx, 'renewal', 'read');
  const [rows, total] = await repo.listRenewals(
    getTenantPrisma(ctx),
    buildPortfolioScope(ctx),
    {
      status: query.status,
      assignedToUserId: query.assignedToUserId,
      dueDateFrom: query.dueDateFrom ? parseDateOnly(query.dueDateFrom) : undefined,
      dueDateTo: query.dueDateTo ? parseDateOnly(query.dueDateTo) : undefined,
    },
    query.sort,
    toSkipTake(query),
  );
  return buildPage(await toResponses(rows), total, query);
}

export async function getById(ctx: RequestContext, id: string): Promise<RenewalResponse> {
  assertCan(ctx, 'renewal', 'read');
  return toResponse(await loadOrFail(getTenantPrisma(ctx), ctx, id));
}

// ---------- Criação manual ----------

export async function createForPolicy(
  ctx: RequestContext,
  policyId: string,
): Promise<RenewalResponse> {
  assertCan(ctx, 'renewal', 'create');
  try {
    return await getTenantPrisma(ctx).$transaction(async (tx) => {
      const policy = await repo.findPolicyForRenewal(tx, policyId, buildPortfolioScope(ctx));
      if (!policy) throw new NotFoundError('Policy not found.');
      if (policy.renewal) throw new ConflictError(ALREADY_EXISTS);
      if (policy.status !== 'ACTIVE' && policy.status !== 'EXPIRED') {
        throw new ConflictError('Only active or expired policies can be renewed.');
      }
      const created = await repo.createRenewal(tx, {
        previousPolicyId: policy.id,
        status: 'PENDING',
        dueDate: policy.endDate,
        createdById: ctx.userId,
      });
      const row = await reload(tx, created.id);
      await audit.record(tx, ctx, {
        action: 'renewal.create',
        entityType: 'renewal',
        entityId: row.id,
        after: snapshot(row),
      });
      return toResponse(row);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError(ALREADY_EXISTS);
    throw error;
  }
}

// ---------- Atribuição e observações ----------

/** Escopo de carteira do usuário atribuído, como o `buildPortfolioScope` faria para ele. */
async function scopeOfMember(
  db: TenantClient,
  role: string,
  userId: string,
): Promise<PortfolioScope> {
  if (role !== 'agent' && role !== 'producer') return { kind: 'all' };
  const partner = await repo.findPartnerByUser(db, userId);
  if (role === 'agent' && partner?.kind === 'AGENT') return { kind: 'agent', agentId: partner.id };
  if (role === 'producer' && partner?.kind === 'PRODUCER') {
    return { kind: 'producer', producerId: partner.id };
  }
  return { kind: 'none' };
}

function renewalUrl(renewalId: string): string {
  return `${env.APP_URL}/renewals/${renewalId}`;
}

export async function update(
  ctx: RequestContext,
  id: string,
  input: RenewalUpdateBody,
  options: { sendEmail?: boolean } = {},
): Promise<RenewalResponse> {
  assertCan(ctx, 'renewal', 'assign');
  let assignee: { id: string; name: string; email: string } | null = null;

  const result = await getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await loadOrFail(tx, ctx, id);
    const assigning =
      input.assignedToUserId !== undefined &&
      input.assignedToUserId !== null &&
      input.assignedToUserId !== before.assignedToUserId;

    if (assigning) {
      const member = await repo.findMember(basePrisma, ctx.brokerageId, input.assignedToUserId!);
      if (!member || !isTenantRole(member.role)) {
        throw new ValidationError('The user is not a member of this brokerage.');
      }
      // Agente ou produtor só pode ser responsável por renovação que ele enxerga.
      const scope = await scopeOfMember(tx, member.role, member.user.id);
      if (!(await repo.policyVisibleTo(tx, before.previousPolicyId, scope))) {
        throw new ValidationError('The user cannot access the policy of this renewal.');
      }
      assignee = member.user;
    }

    const updatedAt = new Date();
    const ok = await repo.updateRenewalIfStatus(tx, id, [before.status], {
      assignedToUserId: input.assignedToUserId,
      notes: input.notes,
      updatedAt,
    });
    if (!ok) throw new ConflictError(RACE);

    const after = await reload(tx, id);
    await audit.record(tx, ctx, {
      action: assigning ? 'renewal.assign' : 'renewal.update',
      entityType: 'renewal',
      entityId: id,
      before: snapshot(before),
      after: snapshot(after),
    });
    return { after, updatedAt };
  });

  // E-mail ao novo responsável, depois do commit (não para quem atribuiu a si mesmo).
  const target = assignee as { id: string; name: string; email: string } | null;
  const sendEmail = options.sendEmail ?? true;
  if (sendEmail && target && target.id !== ctx.userId && isOpen(result.after.status)) {
    const policy = result.after.previousPolicy;
    try {
      await enqueueEmail({
        brokerageId: ctx.brokerageId,
        userId: ctx.userId,
        template: 'renewal-assigned',
        to: target.email,
        data: {
          name: target.name,
          clientName: policy.client.name,
          policyNumber: policy.policyNumber,
          insurerName: policy.insurer.name,
          dueDate: formatDateOnly(result.after.dueDate),
          url: renewalUrl(id),
        },
        idempotencyKey: `renewal-assigned:${id}:${target.id}:${result.updatedAt.getTime()}`,
      });
    } catch (error) {
      // A atribuição já foi gravada; a falha de enfileiramento fica só no log.
      log.error({ err: error, renewalId: id }, 'falha ao enfileirar o e-mail renewal-assigned');
    }
  }
  return toResponse(result.after);
}

// ---------- Proposta de renovação ----------

/** Desloca datas pela mesma duração da vigência anterior (meses inteiros ou dias). */
function termShifter(start: string, end: string): (date: string) => string {
  for (let months = 1; months <= 60; months += 1) {
    if (addMonths(start, months) === end) return (date) => addMonths(date, months);
  }
  const days = daysBetween(start, end);
  return (date) => addDays(date, days);
}

export async function startProposal(
  ctx: RequestContext,
  id: string,
  input: RenewalStartProposalBody,
): Promise<ProposalResponse> {
  assertCan(ctx, 'renewal', 'start-proposal');
  assertCan(ctx, 'proposal', 'create');
  let proposalId: string;
  try {
    proposalId = await getTenantPrisma(ctx).$transaction(
      async (tx) => {
        const renewal = await loadOrFail(tx, ctx, id);
        if (!isOpen(renewal.status)) throw new ConflictError(NOT_OPEN);
        if (renewal.proposal) {
          // IN_PROGRESS com a proposta anterior terminada: o vínculo é desfeito.
          if (!['REJECTED', 'CANCELLED', 'EXPIRED'].includes(renewal.proposal.status)) {
            throw new ConflictError(PROPOSAL_IN_PROGRESS);
          }
          await repo.unlinkProposal(tx, renewal.proposal.id);
        }

        const policy = await repo.findPolicyToCopy(tx, renewal.previousPolicyId);
        if (!policy) throw new NotFoundError('Policy not found.');
        if (policy.client.status !== 'ACTIVE') {
          throw new ValidationError('The client is inactive.');
        }
        const insurer = await proposalsRepo.findInsurerRef(tx, input.insurerId ?? policy.insurerId);
        if (!insurer || insurer.status !== 'ACTIVE') {
          throw new ValidationError('Invalid or inactive insurer.');
        }
        const line = await proposalsRepo.findLineRef(tx, policy.lineId);
        if (!line || line.status !== 'ACTIVE') {
          throw new ValidationError('Invalid or inactive line.');
        }

        // Percentuais lidos dos cadastros atuais (novo congelamento na nova apólice).
        const commission = insurer.defaultCommissionRatePercent ?? policy.commissionRatePercent;
        const agentShare = policy.agent?.commissionSharePercent ?? 0;
        const producerShare = policy.producer?.commissionSharePercent ?? 0;
        if (new D(agentShare).plus(producerShare).gt(100)) {
          throw new ValidationError('The agent and producer shares add up to more than 100%.');
        }

        // Vigência nova: começa no fim da anterior, com a mesma duração.
        const shift = termShifter(formatDateOnly(policy.startDate), formatDateOnly(policy.endDate));
        const startDate = formatDateOnly(policy.endDate);
        const firstDue = policy.installments[0]?.dueDate ?? policy.startDate;

        const pricing = calculatePricing({
          netPremium: policy.netPremium,
          policyFee: policy.policyFee,
          iofRatePercent: line.iofRatePercent,
        });
        const number = await nextSequenceNumber(tx, ctx.brokerageId, 'PRP');
        const created = await proposalsRepo.createProposal(tx, {
          number,
          clientId: policy.clientId,
          insurerId: insurer.id,
          lineId: line.id,
          agentId: policy.agentId,
          producerId: policy.producerId,
          renewalId: renewal.id,
          status: 'DRAFT',
          startDate: parseDateOnly(startDate),
          endDate: parseDateOnly(shift(startDate)),
          validUntil: null,
          netPremium: toApi(policy.netPremium),
          policyFee: toApi(policy.policyFee),
          ...pricing,
          installmentsCount: policy.installmentsCount,
          paymentMethod: policy.paymentMethod,
          firstDueDate: parseDateOnly(shift(formatDateOnly(firstDue))),
          commissionRatePercent: toApi(commission),
          agentSharePercent: toApi(agentShare),
          producerSharePercent: toApi(producerShare),
          notes: `Renovação da apólice ${policy.policyNumber}.`,
          createdById: ctx.userId,
        });
        for (const item of policy.items) {
          await proposalsRepo.createItem(tx, {
            proposalId: created.id,
            coveredItemId: item.coveredItemId,
            coverages: item.coverages as Prisma.InputJsonValue,
            notes: null,
          });
        }

        const ok = await repo.updateRenewalIfStatus(tx, id, ['PENDING', 'IN_PROGRESS'], {
          status: 'IN_PROGRESS',
        });
        if (!ok) throw new ConflictError(RACE);

        await audit.record(tx, ctx, {
          action: 'proposal.create',
          entityType: 'proposal',
          entityId: created.id,
          after: { number, renewalId: renewal.id, previousPolicyId: policy.id, status: 'DRAFT' },
        });
        await audit.record(tx, ctx, {
          action: 'renewal.start_proposal',
          entityType: 'renewal',
          entityId: id,
          before: { status: renewal.status, proposalId: renewal.proposal?.id ?? null },
          after: {
            status: 'IN_PROGRESS',
            proposalId: created.id,
            proposalNumber: number,
            insurerId: insurer.id,
            itemsCount: policy.items.length,
          },
        });
        return created.id;
      },
      { timeout: 20_000 },
    );
  } catch (error) {
    // Duas chamadas simultâneas: o UNIQUE(renewal_id) da proposta barra a segunda.
    if (isUniqueViolation(error)) throw new ConflictError(PROPOSAL_IN_PROGRESS);
    throw error;
  }
  return proposalsService.getById(ctx, proposalId);
}

// ---------- Perdida ----------

export async function markLost(
  ctx: RequestContext,
  id: string,
  input: RenewalLostBody,
): Promise<RenewalResponse> {
  assertCan(ctx, 'renewal', 'mark-lost');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await loadOrFail(tx, ctx, id);
    if (!isOpen(before.status)) throw new ConflictError(NOT_OPEN);
    const ok = await repo.updateRenewalIfStatus(tx, id, ['PENDING', 'IN_PROGRESS'], {
      status: 'LOST',
      lostReason: input.reason,
    });
    if (!ok) throw new ConflictError(RACE);
    const cancelled = before.proposal
      ? (await repo.cancelOpenProposal(tx, before.proposal.id, input.reason)).count
      : 0;

    const after = await reload(tx, id);
    await audit.record(tx, ctx, {
      action: 'renewal.mark_lost',
      entityType: 'renewal',
      entityId: id,
      before: { status: before.status },
      after: {
        status: after.status,
        reason: input.reason,
        cancelledProposalId: cancelled ? before.proposal!.id : null,
      },
    });
    return toResponse(after);
  });
}

// ---------- Job diário renewals.scan (PRD, seções 8.11 e 10.3) ----------

/** Marco do aviso: 7 e 30 dias antes do vencimento; acima disso, o aviso de criação ("60"). */
function milestone(daysUntilDue: number): 7 | 30 | 60 {
  if (daysUntilDue <= 7) return 7;
  if (daysUntilDue <= 30) return 30;
  return 60;
}

export interface RenewalScanResult {
  created: number;
  notified: number;
  events: NotificationEvent[];
}

/**
 * Cria as renovações das apólices ACTIVE que vencem entre hoje e hoje + `RENEWAL_LEAD_DAYS` e
 * avisa sobre as renovações abertas nessa janela (criação, 30 e 7 dias). Idempotente:
 * `previousPolicyId @unique` e `dedupeKey = renewal-due:<id>:<60|30|7>`. Quem chama publica os
 * eventos depois do commit (`publishNotifications`).
 */
export async function scan(
  ctx: RequestContext,
  today: string = todayInSaoPaulo(),
): Promise<RenewalScanResult> {
  assertCan(ctx, 'renewal', 'create');
  const from = parseDateOnly(today);
  const to = parseDateOnly(addDays(today, env.RENEWAL_LEAD_DAYS));
  const managers = await managerUserIds(ctx.brokerageId);

  return getTenantPrisma(ctx).$transaction(
    async (tx) => {
      const created = await repo.createDueRenewals(tx, from, to);
      for (const renewal of created) {
        await audit.record(tx, ctx, {
          action: 'renewal.create',
          entityType: 'renewal',
          entityId: renewal.id,
          after: { previousPolicyId: renewal.previousPolicyId, status: 'PENDING', source: 'scan' },
        });
      }

      const open = await repo.findOpenDueRenewals(tx, from, to);
      const producers = await partnerUserIds(
        tx,
        open.map((renewal) => renewal.previousPolicy.producerId),
      );
      const members = await memberUserIds(ctx.brokerageId, [
        ...open.map((renewal) => renewal.assignedToUserId ?? ''),
        ...producers.values(),
      ]);

      const notifications: NewNotification[] = [];
      for (const renewal of open) {
        const dueDate = formatDateOnly(renewal.dueDate);
        const days = daysBetween(today, dueDate);
        const mark = milestone(days);
        const policy = renewal.previousPolicy;
        // Responsável (se ainda for membro) ou os gestores; e o usuário do produtor da apólice.
        const recipients = new Set(
          renewal.assignedToUserId && members.has(renewal.assignedToUserId)
            ? [renewal.assignedToUserId]
            : managers,
        );
        const producerUser = policy.producerId ? producers.get(policy.producerId) : undefined;
        if (producerUser && members.has(producerUser)) recipients.add(producerUser);

        const when = days === 0 ? 'hoje' : days === 1 ? 'amanhã' : `em ${days} dias`;
        for (const userId of recipients) {
          notifications.push({
            userId,
            type: 'RENEWAL_DUE',
            title: 'Renovação próxima do vencimento',
            body: `A apólice ${policy.policyNumber} de ${policy.client.name} vence ${when} (${formatDateBr(dueDate)}).`,
            link: `/renewals/${renewal.id}`,
            dedupeKey: `renewal-due:${renewal.id}:${mark}`,
          });
        }
      }
      const events = await insertNotifications(tx, ctx.brokerageId, notifications);
      return { created: created.length, notified: events.length, events };
    },
    { timeout: 60_000 },
  );
}

/** `scan` + publicação das notificações depois do commit (usado pelo worker). */
export async function runScan(ctx: RequestContext, today?: string) {
  const result = await scan(ctx, today);
  await publishNotifications(result.events);
  return { created: result.created, notified: result.notified };
}
