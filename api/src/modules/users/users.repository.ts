// Queries do perfil do usuário autenticado. Dados de plataforma (User, Member) não têm tenant:
// todo acesso é filtrado explicitamente pelo próprio userId.
import type { BasePrisma } from '../../shared/db/base-prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';

type Db = BasePrisma | Prisma.TransactionClient;

const userSelect = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  image: true,
  role: true,
  createdAt: true,
} as const;

export function findUserById(db: Db, userId: string) {
  return db.user.findUnique({ where: { id: userId }, select: userSelect });
}

export function updateUserName(db: Db, userId: string, name: string) {
  return db.user.update({ where: { id: userId }, data: { name }, select: userSelect });
}

/** Associações do usuário, da mais recente para a mais antiga. */
export function listMemberships(db: Db, userId: string) {
  return db.member.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    select: {
      role: true,
      brokerage: { select: { id: true, name: true, legalName: true, status: true, plan: true } },
    },
  });
}

/** Vínculos ativos de agente e produtor do usuário em uma corretora. */
export async function findPortfolioLinks(db: Db, brokerageId: string, userId: string) {
  const [agent, producer] = await Promise.all([
    db.agent.findFirst({
      where: { brokerageId, userId, status: 'ACTIVE' },
      select: { id: true },
    }),
    db.producer.findFirst({
      where: { brokerageId, userId, status: 'ACTIVE' },
      select: { id: true },
    }),
  ]);
  return { agentId: agent?.id ?? null, producerId: producer?.id ?? null };
}
