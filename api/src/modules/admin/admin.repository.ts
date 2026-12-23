// Queries da administração da plataforma (PRD, seção 8.21).
// PLATFORM-SCOPE: admin — o superadmin não tem tenant; toda consulta usa o cliente base (ou a
// transação dele) e filtra a corretora explicitamente quando precisa.
import { normalizeCnpj } from '@brokia/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { timestampRange } from '../../shared/date/date.js';
import type { BasePrisma } from '../../shared/db/base-prisma.js';

type Db = BasePrisma | Prisma.TransactionClient;

const DAY_MS = 86_400_000;

// ---------- Métricas ----------

export async function brokerageMetrics(db: Db, now: Date) {
  const [byStatus, byPlan, createdLast30Days] = await Promise.all([
    db.brokerage.groupBy({ by: ['status'], _count: { _all: true } }),
    db.brokerage.groupBy({ by: ['plan'], _count: { _all: true } }),
    db.brokerage.count({ where: { createdAt: { gte: new Date(now.getTime() - 30 * DAY_MS) } } }),
  ]);
  return { byStatus, byPlan, createdLast30Days };
}

/** Bloqueio em vigor: `banned` e sem data de fim (ou fim no futuro). */
export const activeBanWhere = (now: Date): Prisma.UserWhereInput => ({
  banned: true,
  OR: [{ banExpires: null }, { banExpires: { gt: now } }],
});

export async function userMetrics(db: Db, now: Date) {
  const [total, superadmins, banned, withActiveSession] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { role: 'admin' } }),
    db.user.count({ where: activeBanWhere(now) }),
    db.user.count({ where: { sessions: { some: { expiresAt: { gt: now } } } } }),
  ]);
  return { total, superadmins, banned, withActiveSession };
}

export function countActivePolicies(db: Db) {
  return db.policy.count({ where: { status: 'ACTIVE' } });
}

// ---------- Corretoras ----------

export interface BrokerageListFilter {
  q?: string;
  status?: 'ACTIVE' | 'SUSPENDED';
  plan?: 'FREE' | 'PRO' | 'ENTERPRISE';
  createdFrom?: string;
  createdTo?: string;
}

function brokerageWhere(filter: BrokerageListFilter): Prisma.BrokerageWhereInput {
  const createdAt = timestampRange(filter.createdFrom, filter.createdTo);
  const cnpj = filter.q ? normalizeCnpj(filter.q) : '';
  return {
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.plan ? { plan: filter.plan } : {}),
    ...(createdAt ? { createdAt } : {}),
    ...(filter.q
      ? {
          OR: [
            { name: { contains: filter.q, mode: 'insensitive' } },
            { legalName: { contains: filter.q, mode: 'insensitive' } },
            ...(cnpj.length >= 3 ? [{ cnpj: { startsWith: cnpj } }] : []),
          ],
        }
      : {}),
  };
}

export const brokerageItemSelect = {
  id: true,
  name: true,
  legalName: true,
  cnpj: true,
  plan: true,
  status: true,
  city: true,
  state: true,
  createdAt: true,
  _count: {
    select: {
      members: true,
      clients: true,
      policies: { where: { status: 'ACTIVE' } },
    },
  },
} as const satisfies Prisma.BrokerageSelect;
export type BrokerageItemRow = Prisma.BrokerageGetPayload<{ select: typeof brokerageItemSelect }>;

export function listBrokerages(
  db: Db,
  filter: BrokerageListFilter,
  sort: { field: 'createdAt' | 'name' | 'legalName'; direction: 'asc' | 'desc' },
  page: { skip: number; take: number },
) {
  const where = brokerageWhere(filter);
  return Promise.all([
    db.brokerage.findMany({
      where,
      select: brokerageItemSelect,
      orderBy: [{ [sort.field]: sort.direction }, { id: 'asc' }],
      ...page,
    }),
    db.brokerage.count({ where }),
  ]);
}

export const brokerageDetailSelect = {
  ...brokerageItemSelect,
  slug: true,
  susepCode: true,
  email: true,
  phone: true,
  zipCode: true,
  street: true,
  number: true,
  complement: true,
  district: true,
  updatedAt: true,
  _count: {
    select: {
      members: true,
      clients: true,
      policies: { where: { status: 'ACTIVE' } },
      proposals: { where: { deletedAt: null } },
      claims: true,
      deals: true,
      invitations: { where: { status: 'pending' } },
    },
  },
} as const satisfies Prisma.BrokerageSelect;
export type BrokerageDetailRow = Prisma.BrokerageGetPayload<{
  select: typeof brokerageDetailSelect;
}>;

export function findBrokerageDetail(db: Db, id: string) {
  return db.brokerage.findUnique({ where: { id }, select: brokerageDetailSelect });
}

/** Dados que completam o detalhe: dono, membros por papel, apólices e última atividade. */
export async function brokerageDetailExtras(db: Db, id: string) {
  const [owner, byRole, policies, lastAudit] = await Promise.all([
    db.member.findFirst({
      where: { brokerageId: id, role: 'owner' },
      select: { user: { select: { id: true, name: true, email: true } } },
    }),
    db.member.groupBy({ by: ['role'], where: { brokerageId: id }, _count: { _all: true } }),
    db.policy.count({ where: { brokerageId: id } }),
    db.auditLog.findFirst({
      where: { brokerageId: id },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    }),
  ]);
  return { owner: owner?.user ?? null, byRole, policies, lastActivityAt: lastAudit?.createdAt };
}

export function findBrokerageForUpdate(db: Db, id: string) {
  return db.brokerage.findUnique({
    where: { id },
    select: { id: true, name: true, status: true, plan: true },
  });
}

export function updateBrokerage(
  db: Db,
  id: string,
  data: { status?: 'ACTIVE' | 'SUSPENDED'; plan?: 'FREE' | 'PRO' | 'ENTERPRISE' },
) {
  return db.brokerage.update({ where: { id }, data, select: { id: true } });
}

export async function brokerageExists(db: Db, id: string): Promise<boolean> {
  return (await db.brokerage.count({ where: { id } })) > 0;
}

// ---------- Usuários ----------

export interface UserListFilter {
  q?: string;
  brokerageId?: string;
  role?: 'user' | 'admin';
  banned?: boolean;
}

function userWhere(filter: UserListFilter, now: Date): Prisma.UserWhereInput {
  const and: Prisma.UserWhereInput[] = [];
  if (filter.q) {
    and.push({
      OR: [
        { name: { contains: filter.q, mode: 'insensitive' } },
        { email: { contains: filter.q, mode: 'insensitive' } },
      ],
    });
  }
  if (filter.brokerageId) and.push({ members: { some: { brokerageId: filter.brokerageId } } });
  if (filter.role === 'admin') and.push({ role: 'admin' });
  if (filter.role === 'user') and.push({ OR: [{ role: null }, { role: { not: 'admin' } }] });
  if (filter.banned === true) and.push(activeBanWhere(now));
  if (filter.banned === false) {
    and.push({
      OR: [{ banned: null }, { banned: false }, { banExpires: { lte: now } }],
    });
  }
  return and.length ? { AND: and } : {};
}

export const userItemSelect = (now: Date) =>
  ({
    id: true,
    name: true,
    email: true,
    emailVerified: true,
    role: true,
    banned: true,
    banReason: true,
    banExpires: true,
    createdAt: true,
    members: {
      select: { brokerageId: true, role: true, brokerage: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    },
    _count: { select: { sessions: { where: { expiresAt: { gt: now } } } } },
  }) as const satisfies Prisma.UserSelect;
export type UserItemRow = Prisma.UserGetPayload<{ select: ReturnType<typeof userItemSelect> }>;

export function listUsers(
  db: Db,
  filter: UserListFilter,
  page: { skip: number; take: number },
  now: Date,
) {
  const where = userWhere(filter, now);
  return Promise.all([
    db.user.findMany({
      where,
      select: userItemSelect(now),
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      ...page,
    }),
    db.user.count({ where }),
  ]);
}

export function findUserItem(db: Db, id: string, now: Date) {
  return db.user.findUnique({ where: { id }, select: userItemSelect(now) });
}

export function findUserBan(db: Db, id: string) {
  return db.user.findUnique({
    where: { id },
    select: { id: true, email: true, role: true, banned: true, banReason: true, banExpires: true },
  });
}

/** Mesma escrita do `banUser`/`unbanUser` do plugin `admin` do Better Auth. */
export function setUserBan(
  db: Db,
  id: string,
  data: { banned: boolean; banReason: string | null; banExpires: Date | null },
) {
  return db.user.update({ where: { id }, data, select: { id: true } });
}

/** Revoga todas as sessões do usuário (o plugin faz o mesmo ao banir). */
export function deleteUserSessions(db: Db, userId: string) {
  return db.session.deleteMany({ where: { userId } });
}

// ---------- Auditoria global ----------

export function listAuditLogs(
  db: Db,
  where: Prisma.AuditLogWhereInput,
  page: { skip: number; take: number },
) {
  return Promise.all([
    db.auditLog.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...page }),
    db.auditLog.count({ where }),
  ]);
}

export function brokerageNames(db: Db, ids: string[]) {
  return ids.length
    ? db.brokerage.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })
    : Promise.resolve([]);
}
