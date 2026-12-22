// Queries de sinistros (PRD, seção 8.10). O tenant é aplicado pela extensão; o escopo de carteira é
// o da apólice do sinistro (PRD, seção 5.4.4).
import type { Prisma } from '../../generated/prisma/client.js';
import type { PortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { BasePrisma } from '../../shared/db/base-prisma.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';
import type { Sort } from '../../shared/http/pagination.js';
import { policyScopeWhere } from '../policies/policies.repository.js';

export function claimScopeWhere(scope: PortfolioScope): Prisma.ClaimWhereInput {
  return scope.kind === 'all' ? {} : { policy: policyScopeWhere(scope) };
}

const ref = { select: { id: true, name: true } } as const;

export const claimListSelect = {
  id: true,
  number: true,
  insurerClaimNumber: true,
  status: true,
  occurrenceDate: true,
  reportedDate: true,
  claimedAmount: true,
  approvedAmount: true,
  paidAmount: true,
  createdAt: true,
  policy: { select: { id: true, policyNumber: true } },
  client: ref,
  policyItem: {
    select: {
      id: true,
      coveredItem: { select: { id: true, type: true, description: true, identifier: true } },
    },
  },
} as const satisfies Prisma.ClaimSelect;

export const claimDetailSelect = {
  ...claimListSelect,
  policyId: true,
  description: true,
  location: true,
  deductibleAmount: true,
  paidDate: true,
  deniedReason: true,
  closedAt: true,
  createdById: true,
  updatedAt: true,
  policy: {
    select: {
      id: true,
      policyNumber: true,
      insurer: ref,
      line: { select: { id: true, code: true, name: true } },
    },
  },
  history: {
    select: {
      id: true,
      fromStatus: true,
      toStatus: true,
      note: true,
      userId: true,
      createdAt: true,
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  },
} as const satisfies Prisma.ClaimSelect;

export type ClaimListRow = Prisma.ClaimGetPayload<{ select: typeof claimListSelect }>;
export type ClaimDetailRow = Prisma.ClaimGetPayload<{ select: typeof claimDetailSelect }>;
export type ClaimHistoryRow = ClaimDetailRow['history'][number];

export interface ClaimListFilter {
  q?: string;
  status?: Prisma.ClaimWhereInput['status'];
  policyId?: string;
  clientId?: string;
  occurrenceDateFrom?: Date;
  occurrenceDateTo?: Date;
}

function searchWhere(q: string): Prisma.ClaimWhereInput {
  return {
    OR: [
      { number: { contains: q, mode: 'insensitive' } },
      { insurerClaimNumber: { contains: q, mode: 'insensitive' } },
      { policy: { policyNumber: { contains: q, mode: 'insensitive' } } },
      { client: { name: { contains: q, mode: 'insensitive' } } },
    ],
  };
}

export function listClaims(
  db: TenantClient,
  scope: PortfolioScope,
  filter: ClaimListFilter,
  sort: Sort<'createdAt' | 'number' | 'occurrenceDate'>,
  page: { skip: number; take: number },
) {
  const where: Prisma.ClaimWhereInput = {
    AND: [
      claimScopeWhere(scope),
      filter.status ? { status: filter.status } : {},
      filter.policyId ? { policyId: filter.policyId } : {},
      filter.clientId ? { clientId: filter.clientId } : {},
      filter.occurrenceDateFrom || filter.occurrenceDateTo
        ? { occurrenceDate: { gte: filter.occurrenceDateFrom, lte: filter.occurrenceDateTo } }
        : {},
      filter.q ? searchWhere(filter.q) : {},
    ],
  };
  return Promise.all([
    db.claim.findMany({
      where,
      select: claimListSelect,
      orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
      ...page,
    }),
    db.claim.count({ where }),
  ]);
}

export function findClaim(db: TenantClient, id: string, scope: PortfolioScope) {
  return db.claim.findFirst({
    where: { AND: [{ id }, claimScopeWhere(scope)] },
    select: claimDetailSelect,
  });
}

export function findAiSummary(db: TenantClient, claimId: string) {
  return db.aiSummary.findFirst({
    where: { entityType: 'CLAIM', entityId: claimId },
    select: { status: true, content: true, error: true, requestedAt: true, generatedAt: true },
  });
}

/** Apólice com o que as validações de abertura usam (vigência e cancelamento). */
export function findPolicyForClaim(db: TenantClient, policyId: string, scope: PortfolioScope) {
  return db.policy.findFirst({
    where: { AND: [{ id: policyId }, policyScopeWhere(scope)] },
    select: {
      id: true,
      status: true,
      clientId: true,
      startDate: true,
      endDate: true,
      cancellationDate: true,
    },
  });
}

export function findPolicyItem(db: TenantClient, id: string) {
  return db.policyItem.findFirst({
    where: { id },
    select: { id: true, policyId: true, status: true, includedAt: true, excludedAt: true },
  });
}

export function createClaim(
  db: TenantClient,
  data: Omit<Prisma.ClaimUncheckedCreateInput, 'brokerageId'>,
) {
  return db.claim.create({ data: data as Prisma.ClaimUncheckedCreateInput, select: { id: true } });
}

/** Atualiza só se o sinistro ainda estiver no status lido (corrida → `false`). */
export async function updateClaimIfStatus(
  db: TenantClient,
  id: string,
  status: Prisma.ClaimWhereInput['status'],
  data: Prisma.ClaimUncheckedUpdateManyInput,
): Promise<boolean> {
  const { count } = await db.claim.updateMany({ where: { id, status }, data });
  return count === 1;
}

export function createHistory(
  db: TenantClient,
  data: Omit<Prisma.ClaimHistoryUncheckedCreateInput, 'brokerageId'>,
) {
  return db.claimHistory.create({
    data: data as Prisma.ClaimHistoryUncheckedCreateInput,
    select: {
      id: true,
      fromStatus: true,
      toStatus: true,
      note: true,
      userId: true,
      createdAt: true,
    },
  });
}

/** Nomes dos autores do histórico. PLATFORM-SCOPE: só ids vindos do histórico do tenant. */
export function findUserNames(db: BasePrisma, userIds: readonly string[]) {
  if (userIds.length === 0) return Promise.resolve([]);
  return db.user.findMany({
    where: { id: { in: [...userIds] } },
    select: { id: true, name: true },
  });
}
