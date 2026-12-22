// Queries de propostas (PRD, seção 8.7). O tenant é aplicado pela extensão; o escopo de carteira e
// o soft delete (`deletedAt`) aqui.
import type { Prisma } from '../../generated/prisma/client.js';
import { NONE_WHERE, type PortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';
import type { Sort } from '../../shared/http/pagination.js';

/** Escopo de carteira em propostas e apólices (PRD, seção 5.4.4). */
export function proposalScopeWhere(scope: PortfolioScope): Prisma.ProposalWhereInput {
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

/** Proposta visível: não excluída e dentro do escopo. */
export function visibleProposalWhere(scope: PortfolioScope): Prisma.ProposalWhereInput {
  return { AND: [{ deletedAt: null }, proposalScopeWhere(scope)] };
}

const ref = { select: { id: true, name: true } } as const;

export const proposalListSelect = {
  id: true,
  number: true,
  status: true,
  insurerProposalNumber: true,
  startDate: true,
  endDate: true,
  validUntil: true,
  netPremium: true,
  totalPremium: true,
  installmentsCount: true,
  createdAt: true,
  client: { select: { id: true, name: true, document: true } },
  insurer: ref,
  line: { select: { id: true, code: true, name: true } },
  agent: ref,
  producer: ref,
  policy: { select: { id: true } },
  _count: { select: { items: true } },
} as const satisfies Prisma.ProposalSelect;

export const proposalItemSelect = {
  id: true,
  coveredItemId: true,
  coverages: true,
  notes: true,
  coveredItem: {
    select: {
      id: true,
      clientId: true,
      type: true,
      description: true,
      identifier: true,
      status: true,
    },
  },
} as const satisfies Prisma.ProposalItemSelect;

export const proposalDetailSelect = {
  ...proposalListSelect,
  clientId: true,
  insurerId: true,
  lineId: true,
  agentId: true,
  producerId: true,
  dealId: true,
  renewalId: true,
  policyFee: true,
  iofAmount: true,
  firstDueDate: true,
  paymentMethod: true,
  commissionRatePercent: true,
  agentSharePercent: true,
  producerSharePercent: true,
  sentAt: true,
  decidedAt: true,
  rejectionReason: true,
  cancellationReason: true,
  notes: true,
  createdById: true,
  updatedAt: true,
  items: { select: proposalItemSelect, orderBy: { createdAt: 'asc' } },
} as const satisfies Prisma.ProposalSelect;

export type ProposalListRow = Prisma.ProposalGetPayload<{ select: typeof proposalListSelect }>;
export type ProposalDetailRow = Prisma.ProposalGetPayload<{ select: typeof proposalDetailSelect }>;
export type ProposalItemRow = Prisma.ProposalItemGetPayload<{ select: typeof proposalItemSelect }>;

export interface ProposalListFilter {
  q?: string;
  status?: Prisma.ProposalWhereInput['status'];
  clientId?: string;
  insurerId?: string;
  lineId?: string;
  producerId?: string;
  agentId?: string;
  startDateFrom?: Date;
  startDateTo?: Date;
}

function searchWhere(q: string): Prisma.ProposalWhereInput {
  const digits = q.replace(/[\s./-]/g, '').toUpperCase();
  return {
    OR: [
      { number: { contains: q, mode: 'insensitive' } },
      { insurerProposalNumber: { contains: q, mode: 'insensitive' } },
      { client: { name: { contains: q, mode: 'insensitive' } } },
      ...(digits.length >= 3 ? [{ client: { document: { startsWith: digits } } }] : []),
    ],
  };
}

export function listProposals(
  db: TenantClient,
  scope: PortfolioScope,
  filter: ProposalListFilter,
  sort: Sort<'createdAt' | 'number' | 'startDate' | 'totalPremium'>,
  page: { skip: number; take: number },
) {
  const where: Prisma.ProposalWhereInput = {
    AND: [
      visibleProposalWhere(scope),
      filter.status ? { status: filter.status } : {},
      filter.clientId ? { clientId: filter.clientId } : {},
      filter.insurerId ? { insurerId: filter.insurerId } : {},
      filter.lineId ? { lineId: filter.lineId } : {},
      filter.producerId ? { producerId: filter.producerId } : {},
      filter.agentId ? { agentId: filter.agentId } : {},
      filter.startDateFrom || filter.startDateTo
        ? { startDate: { gte: filter.startDateFrom, lte: filter.startDateTo } }
        : {},
      filter.q ? searchWhere(filter.q) : {},
    ],
  };
  return Promise.all([
    db.proposal.findMany({
      where,
      select: proposalListSelect,
      orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
      ...page,
    }),
    db.proposal.count({ where }),
  ]);
}

export function findProposal(db: TenantClient, id: string, scope: PortfolioScope) {
  return db.proposal.findFirst({
    where: { AND: [{ id }, visibleProposalWhere(scope)] },
    select: proposalDetailSelect,
  });
}

export function findAiSummary(db: TenantClient, proposalId: string) {
  return db.aiSummary.findFirst({
    where: { entityType: 'PROPOSAL', entityId: proposalId },
    select: { status: true, content: true, error: true, requestedAt: true, generatedAt: true },
  });
}

export function createProposal(
  db: TenantClient,
  data: Omit<Prisma.ProposalUncheckedCreateInput, 'brokerageId'>,
) {
  return db.proposal.create({
    data: data as Prisma.ProposalUncheckedCreateInput,
    select: { id: true },
  });
}

/** Atualiza só se a proposta ainda estiver no status esperado (corrida → 0 linhas). */
export async function updateProposalIfStatus(
  db: TenantClient,
  id: string,
  status: Prisma.ProposalWhereInput['status'],
  data: Prisma.ProposalUncheckedUpdateManyInput,
): Promise<boolean> {
  const { count } = await db.proposal.updateMany({
    where: { id, deletedAt: null, status },
    data,
  });
  return count === 1;
}

/** APPROVED → CONVERTED na geração da apólice; `false` se outra transação mudou o status. */
export function markConverted(db: TenantClient, id: string): Promise<boolean> {
  return updateProposalIfStatus(db, id, 'APPROVED', { status: 'CONVERTED' });
}

// ---------- Itens ----------

export function createItem(
  db: TenantClient,
  data: Omit<Prisma.ProposalItemUncheckedCreateInput, 'brokerageId'>,
) {
  return db.proposalItem.create({
    data: data as Prisma.ProposalItemUncheckedCreateInput,
    select: { id: true },
  });
}

export function findItem(db: TenantClient, proposalId: string, itemId: string) {
  return db.proposalItem.findFirst({
    where: { id: itemId, proposalId },
    select: proposalItemSelect,
  });
}

export function updateItem(
  db: TenantClient,
  itemId: string,
  data: Prisma.ProposalItemUncheckedUpdateInput,
) {
  return db.proposalItem.update({ where: { id: itemId }, data, select: { id: true } });
}

export function deleteItem(db: TenantClient, itemId: string) {
  return db.proposalItem.delete({ where: { id: itemId } });
}

// ---------- Referências usadas pelas regras ----------

export function findInsurerRef(db: TenantClient, id: string) {
  return db.insurer.findFirst({
    where: { id },
    select: { id: true, name: true, status: true, defaultCommissionRatePercent: true },
  });
}

export function findLineRef(db: TenantClient, id: string) {
  return db.insuranceLine.findFirst({
    where: { id },
    select: { id: true, name: true, status: true, iofRatePercent: true },
  });
}

/** Coberturas do catálogo de um ramo (ativas e inativas; a regra decide). */
export function findLineCoverages(db: TenantClient, lineId: string) {
  return db.coverage.findMany({
    where: { lineId },
    select: { id: true, code: true, name: true, isBasic: true, status: true },
  });
}

export function findPartnerRef(db: TenantClient, id: string) {
  return db.partner.findFirst({
    where: { id },
    select: {
      id: true,
      kind: true,
      name: true,
      status: true,
      parentId: true,
      commissionSharePercent: true,
    },
  });
}

export function findCoveredItemRef(db: TenantClient, id: string) {
  return db.coveredItem.findFirst({
    where: { id },
    select: { id: true, clientId: true, status: true, description: true },
  });
}

/** Escopo de carteira em negociações (PRD, seção 5.4.4); o módulo crm (Sprint 15) reutiliza. */
export function dealScopeWhere(
  scope: PortfolioScope,
  userId: string | null,
): Prisma.DealWhereInput {
  switch (scope.kind) {
    case 'all':
      return {};
    case 'agent':
      return { OR: [{ agentId: scope.agentId }, { producer: { parentId: scope.agentId } }] };
    case 'producer':
      return {
        OR: [{ producerId: scope.producerId }, ...(userId ? [{ ownerUserId: userId }] : [])],
      };
    case 'none':
      return NONE_WHERE;
  }
}

/** Negociação candidata a origem da proposta, já filtrada pelo escopo de carteira. */
export function findDeal(db: TenantClient, id: string, where: Prisma.DealWhereInput) {
  return db.deal.findFirst({
    where: { AND: [{ id }, where] },
    select: {
      id: true,
      clientId: true,
      stage: { select: { kind: true } },
      proposal: { select: { id: true } },
    },
  });
}

/** Devolve a renovação vinculada para PENDING (rejeição, cancelamento, exclusão, expiração). */
export function reopenRenewal(db: TenantClient, renewalId: string) {
  return db.renewal.updateMany({
    where: { id: renewalId, status: { in: ['PENDING', 'IN_PROGRESS'] } },
    data: { status: 'PENDING' },
  });
}

/** Propostas que o job diário deve expirar (`validUntil < hoje`). */
export function findExpirable(db: TenantClient, today: Date) {
  return db.proposal.findMany({
    where: {
      deletedAt: null,
      status: { in: ['SENT', 'UNDER_ANALYSIS', 'APPROVED'] },
      validUntil: { lt: today },
    },
    select: { id: true, status: true, renewalId: true },
  });
}
