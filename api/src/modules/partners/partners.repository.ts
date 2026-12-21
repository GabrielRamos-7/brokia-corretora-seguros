// Queries de agentes e produtores (PRD, seção 8.5). O tenant é aplicado pela extensão; Member e
// User não têm tenant e usam o cliente base com filtro explícito pelo brokerageId do contexto.
import type { Prisma } from '../../generated/prisma/client.js';
import { NONE_WHERE, type PortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { BasePrisma } from '../../shared/db/base-prisma.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';
import type { Sort } from '../../shared/http/pagination.js';

/** Escopo de leitura: agente vê a si mesmo e os produtores dele; produtor só a si mesmo. */
export function partnerScopeWhere(scope: PortfolioScope): Prisma.PartnerWhereInput {
  switch (scope.kind) {
    case 'all':
      return {};
    case 'agent':
      return { OR: [{ id: scope.agentId }, { parentId: scope.agentId }] };
    case 'producer':
      return { id: scope.producerId };
    case 'none':
      return NONE_WHERE;
  }
}

export const partnerSelect = {
  id: true,
  kind: true,
  type: true,
  name: true,
  document: true,
  email: true,
  phone: true,
  susepCode: true,
  commissionSharePercent: true,
  pixKey: true,
  status: true,
  notes: true,
  parentId: true,
  userId: true,
  createdAt: true,
  updatedAt: true,
  parent: { select: { id: true, name: true } },
} as const satisfies Prisma.PartnerSelect;

export type PartnerRow = Prisma.PartnerGetPayload<{ select: typeof partnerSelect }>;

export interface PartnerListFilter {
  kind?: 'AGENT' | 'PRODUCER';
  q?: string;
  status?: 'ACTIVE' | 'INACTIVE';
  type?: 'INDIVIDUAL' | 'COMPANY';
  parentId?: string;
}

export function listPartners(
  db: TenantClient,
  scope: PortfolioScope,
  filter: PartnerListFilter,
  sort: Sort<'name' | 'createdAt'>,
  page: { skip: number; take: number },
) {
  const digits = filter.q?.replace(/[\s./-]/g, '').toUpperCase() ?? '';
  const where: Prisma.PartnerWhereInput = {
    AND: [
      partnerScopeWhere(scope),
      filter.kind ? { kind: filter.kind } : {},
      filter.status ? { status: filter.status } : {},
      filter.type ? { type: filter.type } : {},
      filter.parentId ? { parentId: filter.parentId } : {},
      filter.q
        ? {
            OR: [
              { name: { contains: filter.q, mode: 'insensitive' } },
              { email: { contains: filter.q, mode: 'insensitive' } },
              { susepCode: { contains: filter.q, mode: 'insensitive' } },
              ...(digits.length >= 3 ? [{ document: { startsWith: digits } }] : []),
            ],
          }
        : {},
    ],
  };
  return Promise.all([
    db.partner.findMany({
      where,
      select: partnerSelect,
      orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
      ...page,
    }),
    db.partner.count({ where }),
  ]);
}

export function findPartner(db: TenantClient, id: string, scope: PortfolioScope) {
  return db.partner.findFirst({
    where: { AND: [{ id }, partnerScopeWhere(scope)] },
    select: partnerSelect,
  });
}

export function listProducersOfAgent(db: TenantClient, agentId: string) {
  return db.partner.findMany({
    where: { parentId: agentId },
    select: { id: true, name: true, commissionSharePercent: true, status: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
}

/** Maior repasse entre os produtores ativos do agente (`null` se não houver). */
export async function maxActiveProducerShare(db: TenantClient, agentId: string) {
  const { _max } = await db.partner.aggregate({
    where: { parentId: agentId, status: 'ACTIVE' },
    _max: { commissionSharePercent: true },
  });
  return _max.commissionSharePercent;
}

export function findByDocument(db: TenantClient, document: string, excludeId?: string) {
  return db.partner.findFirst({
    where: { document, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
}

export function findByUser(db: TenantClient, userId: string, excludeId?: string) {
  return db.partner.findFirst({
    where: { userId, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
}

/** Registros que impedem a exclusão. */
export async function usage(db: TenantClient, id: string) {
  const row = await db.partner.findFirst({
    where: { id },
    select: {
      _count: {
        select: {
          children: true,
          clients: true,
          proposalsAsAgent: true,
          proposalsAsProducer: true,
          policiesAsAgent: true,
          policiesAsProducer: true,
          dealsAsAgent: true,
          dealsAsProducer: true,
          splits: true,
        },
      },
    },
  });
  return row?._count ?? null;
}

export function createPartner(
  db: TenantClient,
  data: Omit<Prisma.PartnerUncheckedCreateInput, 'brokerageId'>,
) {
  return db.partner.create({
    data: data as Prisma.PartnerUncheckedCreateInput,
    select: partnerSelect,
  });
}

export function updatePartner(
  db: TenantClient,
  id: string,
  data: Prisma.PartnerUncheckedUpdateInput,
) {
  return db.partner.update({ where: { id }, data, select: partnerSelect });
}

export function deletePartner(db: TenantClient, id: string) {
  return db.partner.delete({ where: { id } });
}

/** Papel do usuário nesta corretora. PLATFORM-SCOPE: Member filtrado pelo brokerageId do contexto. */
export function findMemberRole(db: BasePrisma, brokerageId: string, userId: string) {
  return db.member.findUnique({
    where: { brokerageId_userId: { brokerageId, userId } },
    select: { role: true },
  });
}

/** Nome e e-mail dos usuários vinculados. PLATFORM-SCOPE: só ids vindos de parceiros do tenant. */
export function findUsers(db: BasePrisma, userIds: readonly string[]) {
  if (userIds.length === 0) return Promise.resolve([]);
  return db.user.findMany({
    where: { id: { in: [...userIds] } },
    select: { id: true, name: true, email: true },
  });
}
