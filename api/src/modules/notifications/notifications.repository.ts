// Queries de notificações. Sempre pelo cliente de tenant (ou transação recebida) e sempre
// filtradas pelo usuário dono.
import type { Prisma } from '../../generated/prisma/client.js';
import type { TenantDb, TenantTx } from '../../shared/db/tenant-prisma.js';

type Db = TenantDb | TenantTx;

export const notificationSelect = {
  id: true,
  type: true,
  title: true,
  body: true,
  link: true,
  readAt: true,
  createdAt: true,
} as const satisfies Prisma.NotificationSelect;

export type NotificationRow = Prisma.NotificationGetPayload<{ select: typeof notificationSelect }>;

export function list(
  db: Db,
  userId: string,
  filter: { unreadOnly: boolean },
  page: { skip: number; take: number },
) {
  const where: Prisma.NotificationWhereInput = {
    userId,
    ...(filter.unreadOnly ? { readAt: null } : {}),
  };
  return Promise.all([
    db.notification.findMany({
      where,
      select: notificationSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...page,
    }),
    db.notification.count({ where }),
  ]);
}

export function countUnread(db: Db, userId: string) {
  return db.notification.count({ where: { userId, readAt: null } });
}

export function findOwned(db: Db, id: string, userId: string) {
  return db.notification.findFirst({ where: { id, userId }, select: notificationSelect });
}

export function markRead(db: Db, id: string, userId: string, readAt: Date) {
  return db.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt } });
}

export function markAllRead(db: Db, userId: string, readAt: Date) {
  return db.notification.updateMany({ where: { userId, readAt: null }, data: { readAt } });
}
