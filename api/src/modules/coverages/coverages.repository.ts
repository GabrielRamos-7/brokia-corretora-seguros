// Queries do catálogo de coberturas (PRD, seção 8.4). O tenant é aplicado pela extensão.
import type { Prisma } from '../../generated/prisma/client.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';
import type { Sort } from '../../shared/http/pagination.js';

export const coverageSelect = {
  id: true,
  lineId: true,
  code: true,
  name: true,
  description: true,
  isBasic: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  line: { select: { id: true, code: true, name: true } },
} as const satisfies Prisma.CoverageSelect;

export type CoverageRow = Prisma.CoverageGetPayload<{ select: typeof coverageSelect }>;

export function listCoverages(
  db: TenantClient,
  filter: { lineId?: string; q?: string; status?: 'ACTIVE' | 'INACTIVE' },
  sort: Sort<'name' | 'code' | 'createdAt'>,
  page: { skip: number; take: number },
) {
  const where: Prisma.CoverageWhereInput = {
    ...(filter.lineId ? { lineId: filter.lineId } : {}),
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.q
      ? {
          OR: [
            { name: { contains: filter.q, mode: 'insensitive' } },
            { code: { contains: filter.q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
  return Promise.all([
    db.coverage.findMany({
      where,
      select: coverageSelect,
      orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
      ...page,
    }),
    db.coverage.count({ where }),
  ]);
}

export function findCoverage(db: TenantClient, id: string) {
  return db.coverage.findFirst({ where: { id }, select: coverageSelect });
}

export function findLine(db: TenantClient, id: string) {
  return db.insuranceLine.findFirst({ where: { id }, select: { id: true } });
}

export function findByCode(db: TenantClient, lineId: string, code: string, excludeId?: string) {
  return db.coverage.findFirst({
    where: { lineId, code, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
}

/** Outra cobertura básica ativa no ramo. */
export function findBasic(db: TenantClient, lineId: string, excludeId?: string) {
  return db.coverage.findFirst({
    where: {
      lineId,
      isBasic: true,
      status: 'ACTIVE',
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true, name: true },
  });
}

/** Itens de proposta e de apólice que contrataram a cobertura (JSON `coverages`, D-87). */
export async function usageCount(db: TenantClient, id: string): Promise<number> {
  const filter = { coverages: { array_contains: [{ coverageId: id }] } };
  // Sequencial: roda dentro da transação da exclusão (uma conexão).
  const proposalItems = await db.proposalItem.count({ where: filter });
  const policyItems = await db.policyItem.count({ where: filter });
  return proposalItems + policyItems;
}

export function createCoverage(
  db: TenantClient,
  data: Omit<Prisma.CoverageUncheckedCreateInput, 'brokerageId'>,
) {
  return db.coverage.create({
    data: data as Prisma.CoverageUncheckedCreateInput,
    select: coverageSelect,
  });
}

export function updateCoverage(
  db: TenantClient,
  id: string,
  data: Prisma.CoverageUncheckedUpdateInput,
) {
  return db.coverage.update({ where: { id }, data, select: coverageSelect });
}

export function deleteCoverage(db: TenantClient, id: string) {
  return db.coverage.delete({ where: { id } });
}
