// Queries de itens cobertos (PRD, seção 8.6). O escopo de carteira vem do cliente dono do item.
import type { Prisma } from '../../generated/prisma/client.js';
import type { PortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';
import type { Sort } from '../../shared/http/pagination.js';
import { clientScopeWhere } from '../clients/clients.repository.js';

export function coveredItemScopeWhere(scope: PortfolioScope): Prisma.CoveredItemWhereInput {
  return scope.kind === 'all' ? {} : { client: clientScopeWhere(scope) };
}

export const coveredItemSelect = {
  id: true,
  type: true,
  description: true,
  identifier: true,
  details: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  client: { select: { id: true, name: true, document: true } },
} as const satisfies Prisma.CoveredItemSelect;

export type CoveredItemRow = Prisma.CoveredItemGetPayload<{ select: typeof coveredItemSelect }>;

export const coveredItemDetailSelect = {
  ...coveredItemSelect,
  proposalItems: {
    select: { proposal: { select: { id: true, number: true, status: true } } },
    orderBy: { createdAt: 'desc' },
  },
  policyItems: {
    select: { policy: { select: { id: true, policyNumber: true, status: true } } },
    orderBy: { createdAt: 'desc' },
  },
} as const satisfies Prisma.CoveredItemSelect;

export type CoveredItemDetailRow = Prisma.CoveredItemGetPayload<{
  select: typeof coveredItemDetailSelect;
}>;

export interface CoveredItemListFilter {
  clientId?: string;
  type?: Prisma.CoveredItemWhereInput['type'];
  q?: string;
  status?: 'ACTIVE' | 'INACTIVE';
}

export function listCoveredItems(
  db: TenantClient,
  scope: PortfolioScope,
  filter: CoveredItemListFilter,
  sort: Sort<'createdAt' | 'description'>,
  page: { skip: number; take: number },
) {
  const normalized = filter.q?.replace(/[\s./-]/g, '').toUpperCase() ?? '';
  const where: Prisma.CoveredItemWhereInput = {
    AND: [
      coveredItemScopeWhere(scope),
      filter.clientId ? { clientId: filter.clientId } : {},
      filter.type ? { type: filter.type } : {},
      filter.status ? { status: filter.status } : {},
      filter.q
        ? {
            OR: [
              { description: { contains: filter.q, mode: 'insensitive' } },
              ...(normalized.length >= 3 ? [{ identifier: { startsWith: normalized } }] : []),
            ],
          }
        : {},
    ],
  };
  return Promise.all([
    db.coveredItem.findMany({
      where,
      select: coveredItemSelect,
      orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
      ...page,
    }),
    db.coveredItem.count({ where }),
  ]);
}

export function findCoveredItem(db: TenantClient, id: string, scope: PortfolioScope) {
  return db.coveredItem.findFirst({
    where: { AND: [{ id }, coveredItemScopeWhere(scope)] },
    select: coveredItemDetailSelect,
  });
}

/** Propostas e apólices em que o item aparece. */
export async function usageCount(db: TenantClient, id: string): Promise<number> {
  const row = await db.coveredItem.findFirst({
    where: { id },
    select: { _count: { select: { proposalItems: true, policyItems: true } } },
  });
  return row ? row._count.proposalItems + row._count.policyItems : 0;
}

export function createCoveredItem(
  db: TenantClient,
  data: Omit<Prisma.CoveredItemUncheckedCreateInput, 'brokerageId'>,
) {
  return db.coveredItem.create({
    data: data as Prisma.CoveredItemUncheckedCreateInput,
    select: { id: true },
  });
}

export function updateCoveredItem(
  db: TenantClient,
  id: string,
  data: Prisma.CoveredItemUncheckedUpdateInput,
) {
  return db.coveredItem.update({ where: { id }, data, select: { id: true } });
}

export function deleteCoveredItem(db: TenantClient, id: string) {
  return db.coveredItem.delete({ where: { id } });
}
