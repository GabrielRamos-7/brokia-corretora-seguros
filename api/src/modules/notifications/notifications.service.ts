// Notificações (PRD, seção 8.19). Sem dependência do Fastify.
// Gravação: `insertNotifications` dentro da transação de quem notifica; publicação no Redis só
// depois do commit (`publishNotifications`). `create` faz os dois passos para quem não tem
// transação própria.
import type { Prisma } from '../../generated/prisma/client.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { getTenantPrisma, type TenantTx } from '../../shared/db/tenant-prisma.js';
import { NotFoundError } from '../../shared/errors/domain-errors.js';
import {
  buildPage,
  toSkipTake,
  type Page,
  type PaginationQuery,
} from '../../shared/http/pagination.js';
import {
  publishNotifications,
  type NotificationEvent,
} from '../../shared/notifications/notifications.publisher.js';
import * as repo from './notifications.repository.js';
import type { NotificationResponse, NotificationType } from './notifications.schemas.js';

export interface NewNotification {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  /** Caminho relativo do frontend. */
  link?: string | null;
  /** Mesma chave para o mesmo usuário e corretora nunca gera duas notificações. */
  dedupeKey?: string | null;
}

/** Quem pode gravar: transação do tenant ou do cliente base (com brokerageId explícito). */
type NotificationWriter = TenantTx | Pick<Prisma.TransactionClient, 'notification'>;

export function toNotificationResponse(row: repo.NotificationRow): NotificationResponse {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    link: row.link,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Grava notificações de uma corretora na transação recebida. Conflito de `dedupeKey` é ignorado
 * (`ON CONFLICT DO NOTHING`, sem abortar a transação). Devolve os eventos a publicar depois do
 * commit: só os das notificações realmente criadas.
 */
export async function insertNotifications(
  tx: NotificationWriter,
  brokerageId: string,
  items: readonly NewNotification[],
): Promise<NotificationEvent[]> {
  if (items.length === 0) return [];
  const rows = await (
    tx as Pick<Prisma.TransactionClient, 'notification'>
  ).notification.createManyAndReturn({
    data: items.map((item) => ({
      brokerageId,
      userId: item.userId,
      type: item.type,
      title: item.title,
      body: item.body,
      link: item.link ?? null,
      dedupeKey: item.dedupeKey ?? null,
    })),
    skipDuplicates: true,
    select: { ...repo.notificationSelect, userId: true },
  });
  return rows.map(({ userId, ...row }) => ({
    brokerageId,
    userId,
    notification: toNotificationResponse(row),
  }));
}

/** Cria e publica notificações para usuários da corretora do contexto (jobs e serviços). */
export async function create(
  ctx: RequestContext,
  items: NewNotification | readonly NewNotification[],
): Promise<NotificationEvent[]> {
  const list = Array.isArray(items) ? items : [items as NewNotification];
  const db = getTenantPrisma(ctx);
  const events = await db.$transaction((tx) => insertNotifications(tx, ctx.brokerageId, list));
  await publishNotifications(events);
  return events;
}

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & { unreadOnly: boolean },
): Promise<Page<NotificationResponse>> {
  assertCan(ctx, 'notification', 'read');
  const userId = requireUser(ctx);
  const [rows, total] = await repo.list(
    getTenantPrisma(ctx),
    userId,
    { unreadOnly: query.unreadOnly },
    toSkipTake(query),
  );
  return buildPage(rows.map(toNotificationResponse), total, query);
}

export async function unreadCount(ctx: RequestContext): Promise<{ count: number }> {
  assertCan(ctx, 'notification', 'read');
  return { count: await repo.countUnread(getTenantPrisma(ctx), requireUser(ctx)) };
}

export async function markRead(ctx: RequestContext, id: string): Promise<NotificationResponse> {
  assertCan(ctx, 'notification', 'read');
  const userId = requireUser(ctx);
  const db = getTenantPrisma(ctx);
  // Só o dono: notificação de outro usuário responde 404, como se não existisse.
  await repo.markRead(db, id, userId, new Date());
  const row = await repo.findOwned(db, id, userId);
  if (!row) throw new NotFoundError('Notificação não encontrada.');
  return toNotificationResponse(row);
}

export async function markAllRead(ctx: RequestContext): Promise<{ updated: number }> {
  assertCan(ctx, 'notification', 'read');
  const { count } = await repo.markAllRead(getTenantPrisma(ctx), requireUser(ctx), new Date());
  return { updated: count };
}

function requireUser(ctx: RequestContext): string {
  // Contexto de sistema não tem caixa de notificações.
  if (!ctx.userId) throw new NotFoundError('Notificação não encontrada.');
  return ctx.userId;
}
