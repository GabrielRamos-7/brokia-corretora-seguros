// Queries de membros e vínculos de carteira (PRD, seção 7.6). Member não tem tenant: todo acesso
// usa o cliente base (ou a transação dele) e SEMPRE filtra pelo brokerageId do contexto.
import type { Prisma } from '../../generated/prisma/client.js';
import type { BasePrisma } from '../../shared/db/base-prisma.js';

type Db = BasePrisma | Prisma.TransactionClient;

export const memberSelect = {
  id: true,
  userId: true,
  role: true,
  createdAt: true,
  user: { select: { name: true, email: true } },
} as const satisfies Prisma.MemberSelect;

export type MemberRow = Prisma.MemberGetPayload<{ select: typeof memberSelect }>;

export function listMembers(
  db: Db,
  brokerageId: string,
  filter: { q?: string; role?: string },
  page: { skip: number; take: number },
) {
  const where: Prisma.MemberWhereInput = {
    brokerageId,
    ...(filter.role ? { role: filter.role } : {}),
    ...(filter.q
      ? {
          user: {
            OR: [
              { name: { contains: filter.q, mode: 'insensitive' } },
              { email: { contains: filter.q, mode: 'insensitive' } },
            ],
          },
        }
      : {}),
  };
  return Promise.all([
    db.member.findMany({
      where,
      select: memberSelect,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      ...page,
    }),
    db.member.count({ where }),
  ]);
}

export function findMember(db: Db, brokerageId: string, memberId: string) {
  return db.member.findFirst({ where: { id: memberId, brokerageId }, select: memberSelect });
}

export function findMemberByUser(db: Db, brokerageId: string, userId: string) {
  return db.member.findUnique({
    where: { brokerageId_userId: { brokerageId, userId } },
    select: memberSelect,
  });
}

export function updateRole(db: Db, brokerageId: string, memberId: string, role: string) {
  return db.member.update({
    where: { id: memberId, brokerageId },
    data: { role },
    select: memberSelect,
  });
}

/** Parceiro (agente ou produtor) vinculado a cada usuário, nesta corretora. */
export async function portfolioLinks(db: Db, brokerageId: string, userIds: readonly string[]) {
  const links = new Map<string, string | null>(userIds.map((userId) => [userId, null]));
  if (userIds.length === 0) return links;
  const partners = await db.partner.findMany({
    where: { brokerageId, userId: { in: [...userIds] } },
    select: { id: true, userId: true },
  });
  for (const p of partners) if (p.userId) links.set(p.userId, p.id);
  return links;
}

export function findPartner(db: Db, brokerageId: string, partnerId: string) {
  return db.partner.findFirst({
    where: { id: partnerId, brokerageId },
    select: { id: true, kind: true, status: true, userId: true },
  });
}

/**
 * Vincula o parceiro ao usuário só se continuar ativo e livre (ou já dele). Devolve false
 * quando outro usuário ganhou o vínculo no meio tempo.
 */
export async function linkPartner(db: Db, brokerageId: string, partnerId: string, userId: string) {
  const { count } = await db.partner.updateMany({
    where: { id: partnerId, brokerageId, status: 'ACTIVE', OR: [{ userId: null }, { userId }] },
    data: { userId },
  });
  return count === 1;
}

/** Desfaz o vínculo de carteira do usuário nesta corretora. */
export async function unlinkPartner(db: Db, brokerageId: string, userId: string) {
  await db.partner.updateMany({ where: { brokerageId, userId }, data: { userId: null } });
}

export function deleteMember(db: Db, brokerageId: string, memberId: string) {
  return db.member.delete({ where: { id: memberId, brokerageId } });
}

/** Sessões do usuário com esta corretora ativa passam a não ter corretora (403 TENANT_REQUIRED). */
export function clearActiveBrokerage(db: Db, brokerageId: string, userId: string) {
  return db.session.updateMany({
    where: { userId, activeBrokerageId: brokerageId },
    data: { activeBrokerageId: null },
  });
}
