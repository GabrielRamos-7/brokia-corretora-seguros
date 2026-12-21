// Queries de seguradoras (PRD, seção 8.4). O tenant é aplicado pela extensão do cliente.
import type { Prisma } from '../../generated/prisma/client.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';
import type { Sort } from '../../shared/http/pagination.js';

export const insurerSelect = {
  id: true,
  name: true,
  legalName: true,
  cnpj: true,
  susepCode: true,
  email: true,
  phone: true,
  website: true,
  defaultCommissionRatePercent: true,
  status: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.InsurerSelect;

export type InsurerRow = Prisma.InsurerGetPayload<{ select: typeof insurerSelect }>;

export function listInsurers(
  db: TenantClient,
  filter: { q?: string; status?: 'ACTIVE' | 'INACTIVE' },
  sort: Sort<'createdAt' | 'name'>,
  page: { skip: number; take: number },
) {
  const digits = filter.q?.replace(/[\s./-]/g, '').toUpperCase() ?? '';
  const where: Prisma.InsurerWhereInput = {
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.q
      ? {
          OR: [
            { name: { contains: filter.q, mode: 'insensitive' } },
            { legalName: { contains: filter.q, mode: 'insensitive' } },
            { susepCode: { contains: filter.q, mode: 'insensitive' } },
            ...(digits.length >= 3 ? [{ cnpj: { startsWith: digits } }] : []),
          ],
        }
      : {}),
  };
  return Promise.all([
    db.insurer.findMany({
      where,
      select: insurerSelect,
      orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
      ...page,
    }),
    db.insurer.count({ where }),
  ]);
}

export function findInsurer(db: TenantClient, id: string) {
  return db.insurer.findFirst({ where: { id }, select: insurerSelect });
}

/** Outra seguradora com o mesmo nome (sem diferenciar maiúsculas) ou CNPJ. */
export function findDuplicate(
  db: TenantClient,
  input: { name?: string; cnpj?: string | null },
  excludeId?: string,
) {
  const or: Prisma.InsurerWhereInput[] = [];
  if (input.name) or.push({ name: { equals: input.name, mode: 'insensitive' } });
  if (input.cnpj) or.push({ cnpj: input.cnpj });
  if (or.length === 0) return Promise.resolve(null);
  return db.insurer.findFirst({
    where: { OR: or, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { name: true, cnpj: true },
  });
}

export async function usageCount(db: TenantClient, id: string): Promise<number> {
  const row = await db.insurer.findFirst({
    where: { id },
    select: { _count: { select: { proposals: true, policies: true, deals: true } } },
  });
  return row ? row._count.proposals + row._count.policies + row._count.deals : 0;
}

export function createInsurer(
  db: TenantClient,
  data: Omit<Prisma.InsurerUncheckedCreateInput, 'brokerageId'>,
) {
  return db.insurer.create({
    data: data as Prisma.InsurerUncheckedCreateInput,
    select: insurerSelect,
  });
}

export function updateInsurer(
  db: TenantClient,
  id: string,
  data: Prisma.InsurerUncheckedUpdateInput,
) {
  return db.insurer.update({ where: { id }, data, select: insurerSelect });
}

export function deleteInsurer(db: TenantClient, id: string) {
  return db.insurer.delete({ where: { id } });
}
