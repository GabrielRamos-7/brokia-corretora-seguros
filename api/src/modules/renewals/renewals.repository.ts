// Queries de renovações (PRD, seção 8.11). O tenant é aplicado pela extensão; o escopo de carteira é
// o da apólice anterior.
import type { Prisma } from '../../generated/prisma/client.js';
import type { PortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { BasePrisma } from '../../shared/db/base-prisma.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';
import type { Sort } from '../../shared/http/pagination.js';
import { policyScopeWhere } from '../policies/policies.repository.js';

export function renewalScopeWhere(scope: PortfolioScope): Prisma.RenewalWhereInput {
  return scope.kind === 'all' ? {} : { previousPolicy: policyScopeWhere(scope) };
}

const ref = { select: { id: true, name: true } } as const;

export const renewalSelect = {
  id: true,
  status: true,
  dueDate: true,
  previousPolicyId: true,
  assignedToUserId: true,
  lostReason: true,
  notes: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  previousPolicy: {
    select: {
      id: true,
      policyNumber: true,
      status: true,
      startDate: true,
      endDate: true,
      netPremium: true,
      totalPremium: true,
      client: ref,
      insurer: ref,
      line: { select: { id: true, code: true, name: true } },
      agent: ref,
      producer: ref,
    },
  },
  proposal: {
    select: {
      id: true,
      number: true,
      status: true,
      policy: { select: { id: true, policyNumber: true } },
    },
  },
} as const satisfies Prisma.RenewalSelect;

export type RenewalRow = Prisma.RenewalGetPayload<{ select: typeof renewalSelect }>;

export interface RenewalListFilter {
  status?: Prisma.RenewalWhereInput['status'];
  dueDateFrom?: Date;
  dueDateTo?: Date;
  assignedToUserId?: string;
}

export function listRenewals(
  db: TenantClient,
  scope: PortfolioScope,
  filter: RenewalListFilter,
  sort: Sort<'dueDate' | 'createdAt'>,
  page: { skip: number; take: number },
) {
  const where: Prisma.RenewalWhereInput = {
    AND: [
      renewalScopeWhere(scope),
      filter.status ? { status: filter.status } : {},
      filter.assignedToUserId ? { assignedToUserId: filter.assignedToUserId } : {},
      filter.dueDateFrom || filter.dueDateTo
        ? { dueDate: { gte: filter.dueDateFrom, lte: filter.dueDateTo } }
        : {},
    ],
  };
  return Promise.all([
    db.renewal.findMany({
      where,
      select: renewalSelect,
      orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
      ...page,
    }),
    db.renewal.count({ where }),
  ]);
}

export function findRenewal(db: TenantClient, id: string, scope: PortfolioScope) {
  return db.renewal.findFirst({
    where: { AND: [{ id }, renewalScopeWhere(scope)] },
    select: renewalSelect,
  });
}

export function createRenewal(
  db: TenantClient,
  data: Omit<Prisma.RenewalUncheckedCreateInput, 'brokerageId'>,
) {
  return db.renewal.create({
    data: data as Prisma.RenewalUncheckedCreateInput,
    select: { id: true },
  });
}

/** Atualiza só se a renovação ainda estiver num dos status esperados (corrida → `false`). */
export async function updateRenewalIfStatus(
  db: TenantClient,
  id: string,
  statuses: ('PENDING' | 'IN_PROGRESS' | 'RENEWED' | 'LOST' | 'CANCELLED')[],
  data: Prisma.RenewalUncheckedUpdateManyInput,
): Promise<boolean> {
  const { count } = await db.renewal.updateMany({
    where: { id, status: { in: statuses } },
    data,
  });
  return count === 1;
}

/** Apólice candidata à renovação manual, já filtrada pelo escopo. */
export function findPolicyForRenewal(db: TenantClient, policyId: string, scope: PortfolioScope) {
  return db.policy.findFirst({
    where: { AND: [{ id: policyId }, policyScopeWhere(scope)] },
    select: { id: true, status: true, endDate: true, renewal: { select: { id: true } } },
  });
}

/** O usuário (agente/produtor) enxerga esta apólice? Usado na atribuição. */
export async function policyVisibleTo(
  db: TenantClient,
  policyId: string,
  scope: PortfolioScope,
): Promise<boolean> {
  const found = await db.policy.findFirst({
    where: { AND: [{ id: policyId }, policyScopeWhere(scope)] },
    select: { id: true },
  });
  return found !== null;
}

/** Tudo o que a proposta de renovação copia da apólice anterior. */
export function findPolicyToCopy(db: TenantClient, policyId: string) {
  return db.policy.findFirst({
    where: { id: policyId },
    select: {
      id: true,
      policyNumber: true,
      status: true,
      clientId: true,
      insurerId: true,
      lineId: true,
      agentId: true,
      producerId: true,
      startDate: true,
      endDate: true,
      netPremium: true,
      policyFee: true,
      installmentsCount: true,
      paymentMethod: true,
      commissionRatePercent: true,
      client: { select: { status: true } },
      agent: { select: { id: true, commissionSharePercent: true } },
      producer: { select: { id: true, commissionSharePercent: true } },
      installments: {
        where: { endorsementId: null },
        select: { dueDate: true },
        orderBy: { sequence: 'asc' },
        take: 1,
      },
      items: {
        where: { status: 'ACTIVE', coveredItem: { status: 'ACTIVE' } },
        select: { coveredItemId: true, coverages: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
}

/** Desfaz o vínculo da proposta anterior (terminada) com a renovação. */
export function unlinkProposal(db: TenantClient, proposalId: string) {
  return db.proposal.updateMany({ where: { id: proposalId }, data: { renewalId: null } });
}

/** Proposta de renovação ainda aberta → CANCELLED (renovação perdida). */
export function cancelOpenProposal(db: TenantClient, proposalId: string, reason: string) {
  return db.proposal.updateMany({
    where: {
      id: proposalId,
      deletedAt: null,
      status: { in: ['DRAFT', 'SENT', 'UNDER_ANALYSIS', 'APPROVED'] },
    },
    data: { status: 'CANCELLED', cancellationReason: reason },
  });
}

// ---------- Job renewals.scan ----------

/** Cria as renovações das apólices ACTIVE que vencem na janela; conflito é ignorado (idempotente). */
export async function createDueRenewals(db: TenantClient, from: Date, to: Date) {
  const policies = await db.policy.findMany({
    where: { status: 'ACTIVE', endDate: { gte: from, lte: to }, renewal: { is: null } },
    select: { id: true, endDate: true },
  });
  if (policies.length === 0) return [];
  return db.renewal.createManyAndReturn({
    data: policies.map((policy) => ({
      previousPolicyId: policy.id,
      dueDate: policy.endDate,
      status: 'PENDING' as const,
      createdById: null,
    })) as Prisma.RenewalCreateManyInput[],
    skipDuplicates: true,
    select: { id: true, previousPolicyId: true },
  });
}

/** Renovações abertas que vencem na janela, com o necessário para os avisos. */
export function findOpenDueRenewals(db: TenantClient, from: Date, to: Date) {
  return db.renewal.findMany({
    where: { status: { in: ['PENDING', 'IN_PROGRESS'] }, dueDate: { gte: from, lte: to } },
    select: {
      id: true,
      dueDate: true,
      assignedToUserId: true,
      previousPolicy: {
        select: {
          policyNumber: true,
          producerId: true,
          client: { select: { name: true } },
        },
      },
    },
  });
}

// ---------- Usuários (Member/User não têm tenant) ----------

/** Nomes dos usuários. PLATFORM-SCOPE: só ids vindos de renovações do tenant. */
export function findUserNames(db: BasePrisma, userIds: readonly string[]) {
  if (userIds.length === 0) return Promise.resolve([]);
  return db.user.findMany({
    where: { id: { in: [...new Set(userIds)] } },
    select: { id: true, name: true },
  });
}

/** Membro da corretora com nome e e-mail. PLATFORM-SCOPE: filtrado pelo brokerageId do contexto. */
export function findMember(db: BasePrisma, brokerageId: string, userId: string) {
  return db.member.findUnique({
    where: { brokerageId_userId: { brokerageId, userId } },
    select: { role: true, user: { select: { id: true, name: true, email: true } } },
  });
}

/** Parceiro vinculado ao usuário (para o escopo de agente/produtor na atribuição). */
export function findPartnerByUser(db: TenantClient, userId: string) {
  return db.partner.findFirst({ where: { userId }, select: { id: true, kind: true } });
}
