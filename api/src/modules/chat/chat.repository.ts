// Queries do chat. Sempre pelo cliente de tenant e sempre filtradas pelo usuário dono da sessão.
import type { Prisma } from '../../generated/prisma/client.js';
import type { TenantDb, TenantTx } from '../../shared/db/tenant-prisma.js';

type Db = TenantDb | TenantTx;

export const sessionSelect = {
  id: true,
  title: true,
  lastMessageAt: true,
  createdAt: true,
} as const satisfies Prisma.ChatSessionSelect;
export type SessionRow = Prisma.ChatSessionGetPayload<{ select: typeof sessionSelect }>;

export const messageSelect = {
  id: true,
  role: true,
  content: true,
  status: true,
  errorMessage: true,
  createdAt: true,
} as const satisfies Prisma.ChatMessageSelect;
export type MessageRow = Prisma.ChatMessageGetPayload<{ select: typeof messageSelect }>;

export function listSessions(db: Db, userId: string, page: { skip: number; take: number }) {
  const where: Prisma.ChatSessionWhereInput = { userId };
  return Promise.all([
    db.chatSession.findMany({
      where,
      select: sessionSelect,
      orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
      ...page,
    }),
    db.chatSession.count({ where }),
  ]);
}

export function findSession(db: Db, id: string, userId: string) {
  return db.chatSession.findFirst({ where: { id, userId }, select: sessionSelect });
}

export function createSession(db: Db, data: { userId: string; title: string }) {
  return db.chatSession.create({
    data: data as Prisma.ChatSessionUncheckedCreateInput,
    select: sessionSelect,
  });
}

export function updateSession(db: Db, id: string, data: { title?: string; lastMessageAt?: Date }) {
  return db.chatSession.update({ where: { id }, data, select: sessionSelect });
}

export function deleteSession(db: Db, id: string) {
  return db.chatSession.delete({ where: { id } });
}

/** Página de mensagens anteriores ao cursor (mais novas primeiro; quem chama inverte). */
export async function listMessagesBefore(
  db: Db,
  sessionId: string,
  before: { createdAt: Date; id: string } | null,
  take: number,
) {
  return db.chatMessage.findMany({
    where: {
      sessionId,
      ...(before
        ? {
            OR: [
              { createdAt: { lt: before.createdAt } },
              { createdAt: before.createdAt, id: { lt: before.id } },
            ],
          }
        : {}),
    },
    select: messageSelect,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take,
  });
}

export function findMessage(db: Db, sessionId: string, id: string) {
  return db.chatMessage.findFirst({
    where: { sessionId, id },
    select: { id: true, createdAt: true },
  });
}

export function countMessages(db: Db, sessionId: string) {
  return db.chatMessage.count({ where: { sessionId } });
}

/** Últimas mensagens COMPLETE da sessão (memória do turno), mais novas primeiro. */
export function recentCompleteMessages(db: Db, sessionId: string, take: number, exceptId: string) {
  return db.chatMessage.findMany({
    where: { sessionId, status: 'COMPLETE', id: { not: exceptId } },
    select: { role: true, content: true },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take,
  });
}

export function createMessage(
  db: Db,
  data: {
    sessionId: string;
    role: 'USER' | 'ASSISTANT';
    content: string;
    status: 'COMPLETE' | 'INTERRUPTED' | 'FAILED';
    inputTokens?: number | null;
    outputTokens?: number | null;
    errorMessage?: string | null;
  },
) {
  return db.chatMessage.create({
    data: data as Prisma.ChatMessageUncheckedCreateInput,
    select: messageSelect,
  });
}
