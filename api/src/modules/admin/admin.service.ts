// Administração da plataforma (PRD, seções 8.20 e 8.21). Sem dependência do Fastify.
// Só é chamado por rotas `access: 'superadmin'` (PlatformContext); usa o cliente base
// (PLATFORM-SCOPE: admin). Toda mutação e toda leitura de dados de tenant grava auditoria.
import {
  PLAN_CODES,
  TENANT_ROLES,
  type AdminAuditLogResponse,
  type AdminBrokerageDetail,
  type AdminBrokerageItem,
  type AdminBrokerageUpdateBody,
  type AdminEntity,
  type AdminEntityItem,
  type AdminMetricsResponse,
  type AdminQueueMetrics,
  type AdminUserBanBody,
  type AdminUserItem,
  type PlanCode,
  type TenantRole,
} from '@brokia/shared';
import { createLogger } from '../../core/logger.js';
import { audit } from '../../shared/audit/audit.service.js';
import type { PlatformContext } from '../../shared/context/request-context.js';
import { isUserBanned } from '../../shared/context/resolve-user-context.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import {
  NotFoundError,
  RequestValidationError,
  ValidationError,
} from '../../shared/errors/domain-errors.js';
import { buildPage, toSkipTake, type Page } from '../../shared/http/pagination.js';
import { getAllQueues } from '../../shared/queues/queues.js';
import { auditLogWhere, toAuditLogResponses } from '../users/audit-logs.service.js';
import { ENTITY_STATUSES, listEntities as queryEntities } from './admin-entities.repository.js';
import * as repo from './admin.repository.js';
import type {
  ListAdminAuditLogsQuery,
  ListBrokeragesQuery,
  ListEntitiesQuery,
  ListUsersQuery,
} from './admin.schemas.js';

const log = createLogger('api').child({ component: 'admin' });

/** Contadores das filas não podem travar o painel: passado o prazo, a métrica vem `null`. */
const QUEUE_METRICS_TIMEOUT_MS = 3_000;

// ---------- Métricas ----------

async function queueMetrics(): Promise<AdminQueueMetrics[] | null> {
  const load = Promise.all(
    getAllQueues().map(async (queue) => {
      const counts = await queue.getJobCounts(
        'waiting',
        'active',
        'delayed',
        'failed',
        'completed',
      );
      return {
        name: queue.name,
        waiting: counts.waiting ?? 0,
        active: counts.active ?? 0,
        delayed: counts.delayed ?? 0,
        failed: counts.failed ?? 0,
        completed: counts.completed ?? 0,
      };
    }),
  );
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), QUEUE_METRICS_TIMEOUT_MS);
  });
  try {
    return await Promise.race([load, timeout]);
  } catch (error) {
    log.warn({ err: error }, 'falha ao ler os contadores das filas');
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function getMetrics(): Promise<AdminMetricsResponse> {
  const now = new Date();
  const [brokerages, users, activePolicies, queues] = await Promise.all([
    repo.brokerageMetrics(basePrisma, now),
    repo.userMetrics(basePrisma, now),
    repo.countActivePolicies(basePrisma),
    queueMetrics(),
  ]);
  const byStatus = new Map(brokerages.byStatus.map((row) => [row.status, row._count._all]));
  const byPlan = Object.fromEntries(PLAN_CODES.map((code) => [code, 0])) as Record<
    PlanCode,
    number
  >;
  for (const row of brokerages.byPlan) byPlan[row.plan] = row._count._all;
  const active = byStatus.get('ACTIVE') ?? 0;
  const suspended = byStatus.get('SUSPENDED') ?? 0;
  return {
    brokerages: {
      total: active + suspended,
      active,
      suspended,
      createdLast30Days: brokerages.createdLast30Days,
      byPlan,
    },
    users,
    activePolicies,
    queues,
  };
}

// ---------- Corretoras ----------

function toBrokerageItem(row: repo.BrokerageItemRow): AdminBrokerageItem {
  return {
    id: row.id,
    name: row.name,
    legalName: row.legalName,
    cnpj: row.cnpj,
    plan: row.plan,
    status: row.status,
    city: row.city,
    state: row.state,
    counts: {
      members: row._count.members,
      clients: row._count.clients,
      activePolicies: row._count.policies,
    },
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listBrokerages(
  query: ListBrokeragesQuery,
): Promise<Page<AdminBrokerageItem>> {
  const [rows, total] = await repo.listBrokerages(basePrisma, query, query.sort, toSkipTake(query));
  return buildPage(rows.map(toBrokerageItem), total, query);
}

async function loadBrokerageDetail(id: string): Promise<AdminBrokerageDetail> {
  const row = await repo.findBrokerageDetail(basePrisma, id);
  if (!row) throw new NotFoundError('Brokerage not found.');
  const extras = await repo.brokerageDetailExtras(basePrisma, id);
  const membersByRole = Object.fromEntries(TENANT_ROLES.map((role) => [role, 0])) as Record<
    TenantRole,
    number
  >;
  for (const group of extras.byRole) {
    if ((TENANT_ROLES as readonly string[]).includes(group.role)) {
      membersByRole[group.role as TenantRole] = group._count._all;
    }
  }
  const counts = row._count;
  return {
    ...toBrokerageItem(row),
    slug: row.slug,
    susepCode: row.susepCode,
    email: row.email,
    phone: row.phone,
    zipCode: row.zipCode,
    street: row.street,
    number: row.number,
    complement: row.complement,
    district: row.district,
    owner: extras.owner,
    counts: {
      members: counts.members,
      clients: counts.clients,
      activePolicies: counts.policies,
      proposals: counts.proposals,
      policies: extras.policies,
      claims: counts.claims,
      deals: counts.deals,
      pendingInvitations: counts.invitations,
    },
    membersByRole,
    lastActivityAt: extras.lastActivityAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Detalhe da corretora: dados cadastrais e contadores do tenant → auditoria `admin.read`. */
export async function getBrokerage(
  ctx: PlatformContext,
  id: string,
): Promise<AdminBrokerageDetail> {
  const detail = await loadBrokerageDetail(id);
  await audit.recordSuperadmin(basePrisma, ctx, {
    action: 'admin.read',
    entityType: 'brokerage',
    entityId: id,
    brokerageId: id,
  });
  return detail;
}

/**
 * Suspende/reativa e troca o plano. Cada mudança gera sua auditoria na mesma transação:
 * `admin.brokerage.suspend`, `admin.brokerage.reactivate` e `admin.brokerage.plan_change`.
 * Valores iguais aos atuais não geram escrita nem auditoria. Suspensa, a corretora recusa os
 * membros com `403 BROKERAGE_SUSPENDED` na próxima requisição (o hook relê o status) e sai dos
 * jobs periódicos (o fan-out só lista corretoras ACTIVE).
 */
export async function updateBrokerage(
  ctx: PlatformContext,
  id: string,
  input: AdminBrokerageUpdateBody,
): Promise<AdminBrokerageDetail> {
  await basePrisma.$transaction(async (tx) => {
    const current = await repo.findBrokerageForUpdate(tx, id);
    if (!current) throw new NotFoundError('Brokerage not found.');
    const data: { status?: 'ACTIVE' | 'SUSPENDED'; plan?: PlanCode } = {};
    if (input.status && input.status !== current.status) data.status = input.status;
    if (input.plan && input.plan !== current.plan) data.plan = input.plan;
    if (!data.status && !data.plan) return;

    await repo.updateBrokerage(tx, id, data);
    if (data.status) {
      await audit.recordSuperadmin(tx, ctx, {
        action:
          data.status === 'SUSPENDED' ? 'admin.brokerage.suspend' : 'admin.brokerage.reactivate',
        entityType: 'brokerage',
        entityId: id,
        brokerageId: id,
        before: { status: current.status },
        after: { status: data.status },
      });
    }
    if (data.plan) {
      await audit.recordSuperadmin(tx, ctx, {
        action: 'admin.brokerage.plan_change',
        entityType: 'brokerage',
        entityId: id,
        brokerageId: id,
        before: { plan: current.plan },
        after: { plan: data.plan },
      });
    }
  });
  return loadBrokerageDetail(id);
}

// ---------- Usuários ----------

function toUserItem(row: repo.UserItemRow): AdminUserItem {
  const banned = isUserBanned({ banned: row.banned, banExpires: row.banExpires });
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: row.emailVerified,
    role: row.role === 'admin' ? 'admin' : 'user',
    banned,
    banReason: banned ? row.banReason : null,
    banExpires: banned ? (row.banExpires?.toISOString() ?? null) : null,
    memberships: row.members.map((m) => ({
      brokerageId: m.brokerageId,
      brokerageName: m.brokerage.name,
      role: m.role,
    })),
    activeSessions: row._count.sessions,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listUsers(query: ListUsersQuery): Promise<Page<AdminUserItem>> {
  const now = new Date();
  const [rows, total] = await repo.listUsers(basePrisma, query, toSkipTake(query), now);
  return buildPage(rows.map(toUserItem), total, query);
}

async function loadUserItem(id: string): Promise<AdminUserItem> {
  const row = await repo.findUserItem(basePrisma, id, new Date());
  if (!row) throw new NotFoundError('User not found.');
  return toUserItem(row);
}

/**
 * Bloqueia o usuário e revoga todas as sessões dele, na mesma transação da auditoria
 * `admin.user.ban`. A escrita é a mesma do `banUser` do plugin `admin` do Better Auth
 * (`banned`, `banReason`, `banExpires` + remoção das sessões); a API relê a sessão no banco a cada
 * requisição, então o bloqueio vale na hora.
 */
export async function banUser(
  ctx: PlatformContext,
  id: string,
  input: AdminUserBanBody,
): Promise<AdminUserItem> {
  if (id === ctx.userId) throw new ValidationError('You cannot ban yourself.');
  const now = new Date();
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
  if (expiresAt && expiresAt.getTime() <= now.getTime()) {
    throw new ValidationError('The ban end date must be in the future.');
  }

  await basePrisma.$transaction(async (tx) => {
    const user = await repo.findUserBan(tx, id);
    if (!user) throw new NotFoundError('User not found.');
    await repo.setUserBan(tx, id, { banned: true, banReason: input.reason, banExpires: expiresAt });
    const { count: sessionsRevoked } = await repo.deleteUserSessions(tx, id);
    await audit.recordSuperadmin(tx, ctx, {
      action: 'admin.user.ban',
      entityType: 'user',
      entityId: id,
      brokerageId: null,
      before: {
        banned: isUserBanned({ banned: user.banned, banExpires: user.banExpires }),
        banReason: user.banReason,
        banExpires: user.banExpires,
      },
      after: { banned: true, banReason: input.reason, banExpires: expiresAt, sessionsRevoked },
    });
  });
  return loadUserItem(id);
}

/** Desbloqueia (auditoria `admin.user.unban`). Usuário sem bloqueio: nada muda (idempotente). */
export async function unbanUser(ctx: PlatformContext, id: string): Promise<AdminUserItem> {
  await basePrisma.$transaction(async (tx) => {
    const user = await repo.findUserBan(tx, id);
    if (!user) throw new NotFoundError('User not found.');
    if (!user.banned && !user.banReason && !user.banExpires) return;
    await repo.setUserBan(tx, id, { banned: false, banReason: null, banExpires: null });
    await audit.recordSuperadmin(tx, ctx, {
      action: 'admin.user.unban',
      entityType: 'user',
      entityId: id,
      brokerageId: null,
      before: { banned: user.banned, banReason: user.banReason, banExpires: user.banExpires },
      after: { banned: false, banReason: null, banExpires: null },
    });
  });
  return loadUserItem(id);
}

// ---------- Entidades ----------

/**
 * Leitura de entidades de tenant (allowlist da seção 8.21). Cada consulta grava `admin.read` com
 * a entidade, os filtros e quantos registros foram devolvidos. Corretora inexistente no filtro
 * devolve página vazia (a auditoria fica sem corretora, com o id pedido nos filtros).
 */
export async function listEntities(
  ctx: PlatformContext,
  entity: AdminEntity,
  query: ListEntitiesQuery,
): Promise<Page<AdminEntityItem>> {
  if (query.status && !ENTITY_STATUSES[entity].includes(query.status)) {
    throw new RequestValidationError([
      {
        path: 'querystring.status',
        message: `Invalid status for ${entity}. Use one of: ${ENTITY_STATUSES[entity].join(', ')}.`,
      },
    ]);
  }

  const brokerageFound = query.brokerageId
    ? await repo.brokerageExists(basePrisma, query.brokerageId)
    : true;
  const { rows, total } = brokerageFound
    ? await queryEntities(entity, { ...query, ...toSkipTake(query) })
    : { rows: [], total: 0 };

  await audit.recordSuperadmin(basePrisma, ctx, {
    action: 'admin.read',
    entityType: entity,
    entityId: null,
    brokerageId: brokerageFound ? (query.brokerageId ?? null) : null,
    after: {
      filters: {
        brokerageId: query.brokerageId ?? null,
        q: query.q ?? null,
        status: query.status ?? null,
        from: query.from ?? null,
        to: query.to ?? null,
        page: query.page,
        pageSize: query.pageSize,
      },
      returned: rows.length,
      total,
    },
  });
  return buildPage(rows, total, query);
}

// ---------- Auditoria global ----------

export async function listAuditLogs(
  query: ListAdminAuditLogsQuery,
): Promise<Page<AdminAuditLogResponse>> {
  const where = {
    ...auditLogWhere(query),
    ...(query.brokerageId ? { brokerageId: query.brokerageId } : {}),
  };
  const [rows, total] = await repo.listAuditLogs(basePrisma, where, toSkipTake(query));
  const [responses, brokerages] = await Promise.all([
    toAuditLogResponses(rows),
    repo.brokerageNames(basePrisma, [
      ...new Set(rows.map((r) => r.brokerageId).filter((id): id is string => !!id)),
    ]),
  ]);
  const brokerageById = new Map(brokerages.map((b) => [b.id, b]));
  return buildPage(
    responses.map((response, index) => {
      const brokerageId = rows[index]!.brokerageId;
      return {
        ...response,
        brokerage: brokerageId ? (brokerageById.get(brokerageId) ?? null) : null,
      };
    }),
    total,
    query,
  );
}
