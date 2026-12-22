// Queries de apólices e parcelas (PRD, seção 8.8). O tenant é aplicado pela extensão; o escopo de
// carteira aqui (mesmo filtro das propostas).
import type { Prisma } from '../../generated/prisma/client.js';
import { NONE_WHERE, type PortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';
import type { Sort } from '../../shared/http/pagination.js';

/** Escopo de carteira em apólices (PRD, seção 5.4.4). Reusado por endossos, sinistros e anexos. */
export function policyScopeWhere(scope: PortfolioScope): Prisma.PolicyWhereInput {
  switch (scope.kind) {
    case 'all':
      return {};
    case 'agent':
      return { OR: [{ agentId: scope.agentId }, { producer: { parentId: scope.agentId } }] };
    case 'producer':
      return { producerId: scope.producerId };
    case 'none':
      return NONE_WHERE;
  }
}

const ref = { select: { id: true, name: true } } as const;
const policyRef = { select: { id: true, policyNumber: true } } as const;

export const policyListSelect = {
  id: true,
  policyNumber: true,
  status: true,
  issueDate: true,
  startDate: true,
  endDate: true,
  netPremium: true,
  totalPremium: true,
  installmentsCount: true,
  createdAt: true,
  client: { select: { id: true, name: true, document: true } },
  insurer: ref,
  line: { select: { id: true, code: true, name: true } },
  agent: ref,
  producer: ref,
} as const satisfies Prisma.PolicySelect;

export const policyDetailSelect = {
  ...policyListSelect,
  proposalId: true,
  policyFee: true,
  iofAmount: true,
  paymentMethod: true,
  commissionRatePercent: true,
  agentSharePercent: true,
  producerSharePercent: true,
  cancellationDate: true,
  cancellationReason: true,
  refundNetPremium: true,
  cancelledAt: true,
  notes: true,
  createdById: true,
  updatedAt: true,
  proposal: {
    select: {
      id: true,
      number: true,
      renewal: { select: { previousPolicy: policyRef } },
    },
  },
  renewal: {
    select: {
      id: true,
      status: true,
      dueDate: true,
      proposal: { select: { policy: policyRef } },
    },
  },
  items: {
    select: {
      id: true,
      status: true,
      coverages: true,
      includedAt: true,
      excludedAt: true,
      includedByEndorsementId: true,
      excludedByEndorsementId: true,
      coveredItem: { select: { id: true, type: true, description: true, identifier: true } },
    },
    orderBy: { createdAt: 'asc' },
  },
} as const satisfies Prisma.PolicySelect;

export type PolicyListRow = Prisma.PolicyGetPayload<{ select: typeof policyListSelect }>;
export type PolicyDetailRow = Prisma.PolicyGetPayload<{ select: typeof policyDetailSelect }>;

export interface PolicyListFilter {
  q?: string;
  status?: Prisma.PolicyWhereInput['status'];
  clientId?: string;
  insurerId?: string;
  lineId?: string;
  producerId?: string;
  agentId?: string;
  endDateFrom?: Date;
  endDateTo?: Date;
}

function searchWhere(q: string): Prisma.PolicyWhereInput {
  const digits = q.replace(/[\s./-]/g, '').toUpperCase();
  return {
    OR: [
      { policyNumber: { contains: q, mode: 'insensitive' } },
      { client: { name: { contains: q, mode: 'insensitive' } } },
      ...(digits.length >= 3 ? [{ client: { document: { startsWith: digits } } }] : []),
    ],
  };
}

export function listPolicies(
  db: TenantClient,
  scope: PortfolioScope,
  filter: PolicyListFilter,
  sort: Sort<'createdAt' | 'policyNumber' | 'startDate' | 'endDate' | 'totalPremium'>,
  page: { skip: number; take: number },
) {
  const where: Prisma.PolicyWhereInput = {
    AND: [
      policyScopeWhere(scope),
      filter.status ? { status: filter.status } : {},
      filter.clientId ? { clientId: filter.clientId } : {},
      filter.insurerId ? { insurerId: filter.insurerId } : {},
      filter.lineId ? { lineId: filter.lineId } : {},
      filter.producerId ? { producerId: filter.producerId } : {},
      filter.agentId ? { agentId: filter.agentId } : {},
      filter.endDateFrom || filter.endDateTo
        ? { endDate: { gte: filter.endDateFrom, lte: filter.endDateTo } }
        : {},
      filter.q ? searchWhere(filter.q) : {},
    ],
  };
  return Promise.all([
    db.policy.findMany({
      where,
      select: policyListSelect,
      orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
      ...page,
    }),
    db.policy.count({ where }),
  ]);
}

export function findPolicy(db: TenantClient, id: string, scope: PortfolioScope) {
  return db.policy.findFirst({
    where: { AND: [{ id }, policyScopeWhere(scope)] },
    select: policyDetailSelect,
  });
}

export function findByProposalId(db: TenantClient, proposalId: string) {
  return db.policy.findFirst({ where: { proposalId }, select: policyDetailSelect });
}

export function findByNumber(db: TenantClient, policyNumber: string) {
  return db.policy.findFirst({ where: { policyNumber }, select: { id: true } });
}

/** Soma dos `premiumDelta` dos endossos emitidos (positivos e negativos). */
export async function issuedEndorsementsDelta(db: TenantClient, policyId: string) {
  const result = await db.endorsement.aggregate({
    where: { policyId, status: 'ISSUED' },
    _sum: { premiumDelta: true },
  });
  return result._sum.premiumDelta;
}

export function findAiSummary(db: TenantClient, policyId: string) {
  return db.aiSummary.findFirst({
    where: { entityType: 'POLICY', entityId: policyId },
    select: { status: true, content: true, error: true, requestedAt: true, generatedAt: true },
  });
}

// ---------- Geração a partir da proposta ----------

/** Proposta com tudo o que a apólice copia (itens e coberturas incluídos). */
export function findProposalForConversion(
  db: TenantClient,
  proposalId: string,
  scopeWhere: Prisma.ProposalWhereInput,
) {
  return db.proposal.findFirst({
    where: { AND: [{ id: proposalId }, scopeWhere] },
    select: {
      id: true,
      number: true,
      status: true,
      clientId: true,
      insurerId: true,
      lineId: true,
      agentId: true,
      producerId: true,
      renewalId: true,
      dealId: true,
      startDate: true,
      endDate: true,
      netPremium: true,
      policyFee: true,
      iofAmount: true,
      totalPremium: true,
      installmentsCount: true,
      paymentMethod: true,
      firstDueDate: true,
      commissionRatePercent: true,
      agentSharePercent: true,
      producerSharePercent: true,
      client: { select: { id: true } },
      insurer: { select: { id: true } },
      line: { select: { id: true } },
      items: { select: { coveredItemId: true, coverages: true }, orderBy: { createdAt: 'asc' } },
    },
  });
}

export function createPolicy(
  db: TenantClient,
  data: Omit<Prisma.PolicyUncheckedCreateInput, 'brokerageId'>,
) {
  return db.policy.create({
    data: data as Prisma.PolicyUncheckedCreateInput,
    select: { id: true },
  });
}

/** Itens com as coberturas (JSON copiado como está, D-87). */
export function createItemsAndCoverages(
  db: TenantClient,
  rows: Omit<Prisma.PolicyItemCreateManyInput, 'brokerageId'>[],
) {
  return db.policyItem.createMany({ data: rows as Prisma.PolicyItemCreateManyInput[] });
}

export function createInstallments(
  db: TenantClient,
  rows: Omit<Prisma.PolicyInstallmentCreateManyInput, 'brokerageId'>[],
) {
  return db.policyInstallment.createMany({
    data: rows as Prisma.PolicyInstallmentCreateManyInput[],
  });
}

/** Renovação concluída: `RENEWED` e a apólice anterior `ACTIVE/EXPIRED → RENEWED` (D-88). */
export async function completeRenewal(db: TenantClient, renewalId: string) {
  const renewal = await db.renewal.findFirst({
    where: { id: renewalId },
    select: { id: true, previousPolicyId: true },
  });
  if (!renewal) return null;
  await db.renewal.update({ where: { id: renewal.id }, data: { status: 'RENEWED' } });
  await db.policy.updateMany({
    where: { id: renewal.previousPolicyId, status: { in: ['ACTIVE', 'EXPIRED'] } },
    data: { status: 'RENEWED' },
  });
  return renewal;
}

/** Negociação de origem vai para o fim da etapa WON (`wonAt = now`). */
export async function markDealWon(db: TenantClient, dealId: string) {
  const stage = await db.pipelineStage.findFirst({
    where: { kind: 'WON' },
    orderBy: { position: 'asc' },
    select: { id: true },
  });
  if (!stage) return false;
  const last = await db.deal.aggregate({ where: { stageId: stage.id }, _max: { position: true } });
  await db.deal.update({
    where: { id: dealId },
    data: {
      stageId: stage.id,
      position: (last._max.position ?? 0) + 1024,
      wonAt: new Date(),
      lostAt: null,
      lostReason: null,
    },
  });
  return true;
}

// ---------- Edição e cancelamento ----------

export function updatePolicy(
  db: TenantClient,
  id: string,
  data: Prisma.PolicyUncheckedUpdateInput,
) {
  return db.policy.update({ where: { id }, data, select: { id: true } });
}

/** Atualiza só se a apólice ainda estiver no status esperado (corrida → `false`). */
export async function updatePolicyIfStatus(
  db: TenantClient,
  id: string,
  status: Prisma.PolicyWhereInput['status'],
  data: Prisma.PolicyUncheckedUpdateManyInput,
): Promise<boolean> {
  const { count } = await db.policy.updateMany({ where: { id, status }, data });
  return count === 1;
}

/** Soma do prêmio líquido das parcelas pagas (teto da restituição no cancelamento). */
export async function paidNetAmount(db: TenantClient, policyId: string) {
  const result = await db.policyInstallment.aggregate({
    where: { policyId, status: 'PAID' },
    _sum: { netAmount: true },
  });
  return result._sum.netAmount;
}

export function cancelOpenInstallments(db: TenantClient, policyId: string) {
  return db.policyInstallment.updateMany({
    where: { policyId, status: { in: ['PENDING', 'OVERDUE'] } },
    data: { status: 'CANCELLED' },
  });
}

export function cancelOpenEndorsements(db: TenantClient, policyId: string, reason: string) {
  return db.endorsement.updateMany({
    where: { policyId, status: { in: ['DRAFT', 'REQUESTED'] } },
    data: { status: 'CANCELLED', cancellationReason: reason },
  });
}

/** Renovação aberta da apólice e a proposta de renovação em rascunho, se houver. */
export function findOpenRenewal(db: TenantClient, policyId: string) {
  return db.renewal.findFirst({
    where: { previousPolicyId: policyId, status: { in: ['PENDING', 'IN_PROGRESS'] } },
    select: { id: true, status: true, proposal: { select: { id: true, status: true } } },
  });
}

export function cancelRenewal(db: TenantClient, renewalId: string) {
  return db.renewal.updateMany({
    where: { id: renewalId, status: { in: ['PENDING', 'IN_PROGRESS'] } },
    data: { status: 'CANCELLED' },
  });
}

export function cancelDraftProposal(db: TenantClient, proposalId: string, reason: string) {
  return db.proposal.updateMany({
    where: { id: proposalId, status: 'DRAFT', deletedAt: null },
    data: { status: 'CANCELLED', cancellationReason: reason },
  });
}

/** Job diário `policies.expire`: `ACTIVE` com `endDate < hoje` → `EXPIRED` (condicional). */
export function expireDue(db: TenantClient, today: Date) {
  return db.policy.updateManyAndReturn({
    where: { status: 'ACTIVE', endDate: { lt: today } },
    data: { status: 'EXPIRED' },
    select: { id: true, policyNumber: true },
  });
}

// ---------- Parcelas ----------

export const installmentSelect = {
  id: true,
  policyId: true,
  endorsementId: true,
  sequence: true,
  label: true,
  dueDate: true,
  amount: true,
  netAmount: true,
  status: true,
  paidAt: true,
  paidById: true,
  commissions: {
    where: { kind: 'REGULAR', status: { not: 'CANCELLED' } },
    select: { id: true, status: true },
    take: 1,
  },
} as const satisfies Prisma.PolicyInstallmentSelect;

export type InstallmentRow = Prisma.PolicyInstallmentGetPayload<{
  select: typeof installmentSelect;
}>;

export function listInstallments(db: TenantClient, policyId: string) {
  return db.policyInstallment.findMany({
    where: { policyId },
    select: installmentSelect,
    orderBy: { sequence: 'asc' },
  });
}

export interface InstallmentSearchFilter {
  status?: Prisma.PolicyInstallmentWhereInput['status'];
  dueFrom?: Date;
  dueTo?: Date;
}

function installmentSearchWhere(
  scope: PortfolioScope,
  filter: InstallmentSearchFilter,
): Prisma.PolicyInstallmentWhereInput {
  return {
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.dueFrom || filter.dueTo
      ? {
          dueDate: {
            ...(filter.dueFrom ? { gte: filter.dueFrom } : {}),
            ...(filter.dueTo ? { lte: filter.dueTo } : {}),
          },
        }
      : {}),
    policy: policyScopeWhere(scope),
  };
}

/** Parcelas de todas as apólices da carteira (consulta do assistente), por vencimento. */
export function searchInstallments(
  db: TenantClient,
  scope: PortfolioScope,
  filter: InstallmentSearchFilter,
  take: number,
) {
  return db.policyInstallment.findMany({
    where: installmentSearchWhere(scope, filter),
    select: {
      ...installmentSelect,
      policy: { select: { id: true, policyNumber: true, client: ref } },
    },
    orderBy: [{ dueDate: 'asc' }, { sequence: 'asc' }],
    take,
  });
}

export function countInstallments(
  db: TenantClient,
  scope: PortfolioScope,
  filter: InstallmentSearchFilter,
) {
  return db.policyInstallment.count({ where: installmentSearchWhere(scope, filter) });
}

export function findInstallment(db: TenantClient, policyId: string, installmentId: string) {
  return db.policyInstallment.findFirst({
    where: { id: installmentId, policyId },
    select: installmentSelect,
  });
}

/** Atualiza a parcela só se ela ainda estiver num dos status esperados (corrida → `false`). */
export async function updateInstallmentIfStatus(
  db: TenantClient,
  id: string,
  statuses: ('PENDING' | 'PAID' | 'OVERDUE' | 'CANCELLED')[],
  data: Prisma.PolicyInstallmentUncheckedUpdateManyInput,
): Promise<boolean> {
  const { count } = await db.policyInstallment.updateMany({
    where: { id, status: { in: statuses } },
    data,
  });
  return count === 1;
}

/**
 * Job diário: `PENDING` com vencimento passado → `OVERDUE`. Parcelas de apólice cancelada já
 * estão `CANCELLED`, então não entram.
 */
export function markOverdue(db: TenantClient, today: Date) {
  return db.policyInstallment.updateManyAndReturn({
    where: { status: 'PENDING', dueDate: { lt: today } },
    data: { status: 'OVERDUE' },
    select: { id: true, policyId: true },
  });
}

/** Dados das parcelas recém-vencidas para os avisos (`installments.mark-overdue`). */
export function findOverdueDetails(db: TenantClient, ids: readonly string[]) {
  return db.policyInstallment.findMany({
    where: { id: { in: [...ids] } },
    select: {
      id: true,
      label: true,
      dueDate: true,
      policy: {
        select: {
          id: true,
          policyNumber: true,
          producerId: true,
          client: { select: { name: true } },
        },
      },
    },
  });
}
