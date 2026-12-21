// Queries de ramos (PRD, seção 8.4). O tenant é aplicado pela extensão do cliente.
import type { Prisma } from '../../generated/prisma/client.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';
import type { Sort } from '../../shared/http/pagination.js';

export const lineSelect = {
  id: true,
  code: true,
  name: true,
  description: true,
  iofRatePercent: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { coverages: true } },
} as const satisfies Prisma.InsuranceLineSelect;

export type LineRow = Prisma.InsuranceLineGetPayload<{ select: typeof lineSelect }>;

export const lineCoverageSelect = {
  id: true,
  code: true,
  name: true,
  description: true,
  isBasic: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.CoverageSelect;

export function listLines(
  db: TenantClient,
  filter: { q?: string; status?: 'ACTIVE' | 'INACTIVE' },
  sort: Sort<'name' | 'code' | 'createdAt'>,
  page: { skip: number; take: number },
) {
  const where: Prisma.InsuranceLineWhereInput = {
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
    db.insuranceLine.findMany({
      where,
      select: lineSelect,
      orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
      ...page,
    }),
    db.insuranceLine.count({ where }),
  ]);
}

export function findLine(db: TenantClient, id: string) {
  return db.insuranceLine.findFirst({ where: { id }, select: lineSelect });
}

export function findLineWithCoverages(db: TenantClient, id: string) {
  return db.insuranceLine.findFirst({
    where: { id },
    select: {
      ...lineSelect,
      coverages: {
        select: lineCoverageSelect,
        orderBy: [{ isBasic: 'desc' }, { name: 'asc' }],
      },
    },
  });
}

/** Outro ramo com o mesmo código ou nome (sem diferenciar maiúsculas). */
export function findDuplicate(
  db: TenantClient,
  input: { code?: string; name?: string },
  excludeId?: string,
) {
  const or: Prisma.InsuranceLineWhereInput[] = [];
  if (input.code) or.push({ code: input.code });
  if (input.name) or.push({ name: { equals: input.name, mode: 'insensitive' } });
  if (or.length === 0) return Promise.resolve(null);
  return db.insuranceLine.findFirst({
    where: { OR: or, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { code: true, name: true },
  });
}

/** Propostas, apólices e negociações do ramo. */
export async function usageCount(db: TenantClient, id: string): Promise<number> {
  const row = await db.insuranceLine.findFirst({
    where: { id },
    select: { _count: { select: { proposals: true, policies: true, deals: true } } },
  });
  return row ? row._count.proposals + row._count.policies + row._count.deals : 0;
}

export function createLine(
  db: TenantClient,
  data: Omit<Prisma.InsuranceLineUncheckedCreateInput, 'brokerageId'>,
) {
  return db.insuranceLine.create({
    data: data as Prisma.InsuranceLineUncheckedCreateInput,
    select: lineSelect,
  });
}

export function updateLine(
  db: TenantClient,
  id: string,
  data: Prisma.InsuranceLineUncheckedUpdateInput,
) {
  return db.insuranceLine.update({ where: { id }, data, select: lineSelect });
}

/** Remove o ramo e o catálogo de coberturas dele (o serviço já conferiu que nada está em uso). */
export async function deleteLine(db: TenantClient, id: string) {
  await db.coverage.deleteMany({ where: { lineId: id } });
  await db.insuranceLine.delete({ where: { id } });
}
