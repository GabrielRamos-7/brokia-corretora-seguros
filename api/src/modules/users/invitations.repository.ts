// Queries de convites. Invitation não tem tenant: rotas autenticadas filtram pelo brokerageId do
// contexto; rotas públicas buscam pelo id (UUID aleatório que só chega ao e-mail convidado).
import type { Prisma } from '../../generated/prisma/client.js';
import type { BasePrisma } from '../../shared/db/base-prisma.js';

type Db = BasePrisma | Prisma.TransactionClient;

export const invitationSelect = {
  id: true,
  brokerageId: true,
  email: true,
  role: true,
  status: true,
  expiresAt: true,
  agentId: true,
  producerId: true,
  createdAt: true,
  inviter: { select: { id: true, name: true } },
} as const satisfies Prisma.InvitationSelect;

export type InvitationRow = Prisma.InvitationGetPayload<{ select: typeof invitationSelect }>;

export type InvitationStatusFilter = 'pending' | 'accepted' | 'canceled' | 'expired';

function statusWhere(status: InvitationStatusFilter | undefined, now: Date) {
  switch (status) {
    case 'pending':
      return { status: 'pending', expiresAt: { gt: now } };
    case 'expired':
      return { status: 'pending', expiresAt: { lte: now } };
    case 'accepted':
      return { status: 'accepted' };
    case 'canceled':
      return { status: { in: ['canceled', 'rejected'] } };
    default:
      return {};
  }
}

export function listInvitations(
  db: Db,
  brokerageId: string,
  status: InvitationStatusFilter | undefined,
  now: Date,
  page: { skip: number; take: number },
) {
  const where: Prisma.InvitationWhereInput = { brokerageId, ...statusWhere(status, now) };
  return Promise.all([
    db.invitation.findMany({
      where,
      select: invitationSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...page,
    }),
    db.invitation.count({ where }),
  ]);
}

export function findInvitation(db: Db, brokerageId: string, id: string) {
  return db.invitation.findFirst({ where: { id, brokerageId }, select: invitationSelect });
}

/** Convite pelo id, com a corretora (rotas públicas e aceite). */
export function findInvitationForAccept(db: Db, id: string) {
  return db.invitation.findUnique({
    where: { id },
    select: { ...invitationSelect, brokerage: { select: { id: true, name: true } } },
  });
}

/**
 * Serializa convites do mesmo e-mail na mesma corretora até o fim da transação: garante "um
 * convite pendente por e-mail por corretora" mesmo com pedidos simultâneos.
 */
export async function lockInvitationEmail(
  tx: Prisma.TransactionClient,
  brokerageId: string,
  email: string,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`invitation:${brokerageId}:${email}`}, 0))`;
}

export function findOpenInvitation(db: Db, brokerageId: string, email: string, now: Date) {
  return db.invitation.findFirst({
    where: { brokerageId, email, status: 'pending', expiresAt: { gt: now } },
    select: { id: true },
  });
}

/** Convites vencidos do mesmo e-mail viram `canceled` ao criar um novo. */
export function cancelExpired(db: Db, brokerageId: string, email: string, now: Date) {
  return db.invitation.updateMany({
    where: { brokerageId, email, status: 'pending', expiresAt: { lte: now } },
    data: { status: 'canceled' },
  });
}

export async function isMemberEmail(db: Db, brokerageId: string, email: string) {
  return (await db.member.count({ where: { brokerageId, user: { email } } })) > 0;
}

export function createInvitation(db: Db, data: Prisma.InvitationUncheckedCreateInput) {
  return db.invitation.create({ data, select: invitationSelect });
}

export function updateInvitation(
  db: Db,
  brokerageId: string,
  id: string,
  data: Prisma.InvitationUncheckedUpdateInput,
) {
  return db.invitation.update({ where: { id, brokerageId }, data, select: invitationSelect });
}

/** Marca como aceito só se ainda estiver pendente e válido (corrida entre dois aceites). */
export async function markAccepted(db: Db, id: string, now: Date): Promise<boolean> {
  const { count } = await db.invitation.updateMany({
    where: { id, status: 'pending', expiresAt: { gt: now } },
    data: { status: 'accepted' },
  });
  return count === 1;
}

export function findUserByEmail(db: Db, email: string) {
  return db.user.findUnique({ where: { email }, select: { id: true, name: true } });
}

export function findMembership(db: Db, brokerageId: string, userId: string) {
  return db.member.findUnique({
    where: { brokerageId_userId: { brokerageId, userId } },
    select: { id: true },
  });
}
