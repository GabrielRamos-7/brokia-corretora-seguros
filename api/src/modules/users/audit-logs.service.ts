// Log de auditoria da corretora (PRD, seções 8.20 e 9.3): só leitura, só owner/admin, só a
// própria corretora. Sem dependência do Fastify.
import type { AuditLogResponse, AuditLogsFilter } from '@brokia/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { timestampRange } from '../../shared/date/date.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import { getTenantPrisma } from '../../shared/db/tenant-prisma.js';
import {
  buildPage,
  toSkipTake,
  type Page,
  type PaginationQuery,
} from '../../shared/http/pagination.js';

const ACTOR_TYPES = new Set(['user', 'system', 'superadmin']);

type AuditLogRow = Prisma.AuditLogGetPayload<object>;

/**
 * Linhas da auditoria → resposta da API, com nome e e-mail de quem executou. Usado pelo log da
 * corretora e pelo log global do superadmin.
 */
export async function toAuditLogResponses(rows: AuditLogRow[]): Promise<AuditLogResponse[]> {
  const actorIds = [...new Set(rows.map((r) => r.actorUserId).filter((id): id is string => !!id))];
  // PLATFORM-SCOPE: nome e e-mail de quem executou as ações listadas
  const actors = actorIds.length
    ? await basePrisma.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const actorById = new Map(actors.map((a) => [a.id, a]));

  return rows.map((row) => ({
    id: row.id,
    actorType: (ACTOR_TYPES.has(row.actorType)
      ? row.actorType
      : 'system') as AuditLogResponse['actorType'],
    actor: row.actorUserId ? (actorById.get(row.actorUserId) ?? null) : null,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    changes: row.changes ?? null,
    ip: row.ip,
    userAgent: row.userAgent,
    requestId: row.requestId,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Filtros comuns aos dois logs (datas são dias em America/Sao_Paulo). */
export function auditLogWhere(query: AuditLogsFilter): Prisma.AuditLogWhereInput {
  const createdAt = timestampRange(query.from, query.to);
  return {
    ...(query.action ? { action: query.action } : {}),
    ...(query.entityType ? { entityType: query.entityType } : {}),
    ...(query.entityId ? { entityId: query.entityId } : {}),
    ...(query.actorUserId ? { actorUserId: query.actorUserId } : {}),
    ...(createdAt ? { createdAt } : {}),
  };
}

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & AuditLogsFilter,
): Promise<Page<AuditLogResponse>> {
  assertCan(ctx, 'auditLog', 'read');
  const where = auditLogWhere(query);
  const db = getTenantPrisma(ctx);
  const [rows, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...toSkipTake(query),
    }),
    db.auditLog.count({ where }),
  ]);
  return buildPage(await toAuditLogResponses(rows), total, query);
}
