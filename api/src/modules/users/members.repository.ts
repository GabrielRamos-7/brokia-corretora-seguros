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

/** Agentes e produtores vinculados aos usuários, nesta corretora. */
export async function portfolioLinks(db: Db, brokerageId: string, userIds: readonly string[]) {
  if (userIds.length === 0)
    return new Map<string, { agentId: string | null; producerId: string | null }>();
  const [agents, producers] = await Promise.all([
    db.agent.findMany({
      where: { brokerageId, userId: { in: [...userIds] } },
      select: { id: true, userId: true },
    }),
    db.producer.findMany({
      where: { brokerageId, userId: { in: [...userIds] } },
      select: { id: true, userId: true },
    }),
  ]);
  const links = new Map<string, { agentId: string | null; producerId: string | null }>();
  for (const userId of userIds) links.set(userId, { agentId: null, producerId: null });
  for (const a of agents) if (a.userId) links.get(a.userId)!.agentId = a.id;
  for (const p of producers) if (p.userId) links.get(p.userId)!.producerId = p.id;
  return links;
}

/** Agente ativo da corretora, livre ou já vinculado a este usuário? */
export function findLinkableAgent(db: Db, brokerageId: string, agentId: string) {
  return db.agent.findFirst({
    where: { id: agentId, brokerageId },
    select: { id: true, status: true, userId: true },
  });
}

export function findLinkableProducer(db: Db, brokerageId: string, producerId: string) {
  return db.producer.findFirst({
    where: { id: producerId, brokerageId },
    select: { id: true, status: true, userId: true },
  });
}

/**
 * Vincula agente/produtor ao usuário só se continuar ativo e livre (ou já dele). Devolve false
 * quando outro usuário ganhou o vínculo no meio tempo.
 */
export async function linkAgent(db: Db, brokerageId: string, agentId: string, userId: string) {
  const { count } = await db.agent.updateMany({
    where: { id: agentId, brokerageId, status: 'ACTIVE', OR: [{ userId: null }, { userId }] },
    data: { userId },
  });
  return count === 1;
}

export async function linkProducer(
  db: Db,
  brokerageId: string,
  producerId: string,
  userId: string,
) {
  const { count } = await db.producer.updateMany({
    where: { id: producerId, brokerageId, status: 'ACTIVE', OR: [{ userId: null }, { userId }] },
    data: { userId },
  });
  return count === 1;
}

/** Desfaz vínculos de agente e/ou produtor do usuário nesta corretora. */
export async function unlinkPortfolio(
  db: Db,
  brokerageId: string,
  userId: string,
  which: { agent: boolean; producer: boolean },
) {
  await Promise.all([
    which.agent
      ? db.agent.updateMany({ where: { brokerageId, userId }, data: { userId: null } })
      : null,
    which.producer
      ? db.producer.updateMany({ where: { brokerageId, userId }, data: { userId: null } })
      : null,
  ]);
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
