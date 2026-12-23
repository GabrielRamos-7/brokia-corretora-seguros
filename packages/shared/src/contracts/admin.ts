// Contratos da administração da plataforma (PRD, seções 8.21 e 9.19). Só o superadmin
// (User.role 'admin') usa estas rotas; a corretora ativa não é exigida.
import { z } from 'zod';
import { PLAN_CODES } from '../plans.js';
import { TENANT_ROLES } from '../auth/permissions.js';
import { auditLogResponseSchema } from './audit-logs.js';
import { dateOnlySchema } from './common.js';
import { brokerageStatusSchema } from './users.js';

const planCodeSchema = z.enum(PLAN_CODES);

export const BROKERAGE_STATUSES = brokerageStatusSchema.options;
export type BrokerageStatus = z.infer<typeof brokerageStatusSchema>;

export const BROKERAGE_STATUS_LABELS: Record<BrokerageStatus, string> = {
  ACTIVE: 'Ativa',
  SUSPENDED: 'Suspensa',
};

/** Papel de plataforma do plugin `admin` do Better Auth: `admin` é o superadmin. */
export const PLATFORM_ROLES = ['user', 'admin'] as const;
export const platformRoleSchema = z.enum(PLATFORM_ROLES);
export type PlatformRole = z.infer<typeof platformRoleSchema>;

export const PLATFORM_ROLE_LABELS: Record<PlatformRole, string> = {
  user: 'Usuário',
  admin: 'Superadmin',
};

/** `?flag=true|false` em querystring. */
const booleanQuerySchema = z
  .enum(['true', 'false'])
  .optional()
  .transform((value) => (value === undefined ? undefined : value === 'true'));

const periodRefine = <T extends { from?: string; to?: string }>(q: T) =>
  !q.from || !q.to || q.from <= q.to;
const PERIOD_MESSAGE = 'The start date must be on or before the end date.';

// ---------- Métricas ----------

export const adminQueueMetricsSchema = z.object({
  name: z.string(),
  waiting: z.number().int(),
  active: z.number().int(),
  delayed: z.number().int(),
  failed: z.number().int(),
  completed: z.number().int(),
});
export type AdminQueueMetrics = z.infer<typeof adminQueueMetricsSchema>;

export const adminMetricsResponseSchema = z.object({
  brokerages: z.object({
    total: z.number().int(),
    active: z.number().int(),
    suspended: z.number().int(),
    /** Corretoras criadas nos últimos 30 dias. */
    createdLast30Days: z.number().int(),
    byPlan: z.record(planCodeSchema, z.number().int()),
  }),
  users: z.object({
    total: z.number().int(),
    superadmins: z.number().int(),
    banned: z.number().int(),
    /** Usuários com ao menos uma sessão válida. */
    withActiveSession: z.number().int(),
  }),
  activePolicies: z.number().int(),
  /** Contadores por fila; `null` quando o Redis não respondeu. */
  queues: z.array(adminQueueMetricsSchema).nullable(),
});
export type AdminMetricsResponse = z.infer<typeof adminMetricsResponseSchema>;

// ---------- Corretoras ----------

export const ADMIN_BROKERAGE_SORT_FIELDS = ['createdAt', 'name', 'legalName'] as const;

export const adminBrokeragesFilterSchema = z
  .object({
    /** Nome, razão social ou CNPJ (com ou sem máscara). */
    q: z.string().trim().min(1).max(100).optional(),
    status: brokerageStatusSchema.optional(),
    plan: planCodeSchema.optional(),
    createdFrom: dateOnlySchema.optional(),
    createdTo: dateOnlySchema.optional(),
  })
  .refine((q) => !q.createdFrom || !q.createdTo || q.createdFrom <= q.createdTo, {
    message: PERIOD_MESSAGE,
    path: ['createdFrom'],
  });
export type AdminBrokeragesFilter = z.infer<typeof adminBrokeragesFilterSchema>;

const brokerageCountsSchema = z.object({
  members: z.number().int(),
  clients: z.number().int(),
  activePolicies: z.number().int(),
});

export const adminBrokerageItemSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  legalName: z.string(),
  cnpj: z.string(),
  plan: planCodeSchema,
  status: brokerageStatusSchema,
  city: z.string().nullable(),
  state: z.string().nullable(),
  counts: brokerageCountsSchema,
  createdAt: z.iso.datetime(),
});
export type AdminBrokerageItem = z.infer<typeof adminBrokerageItemSchema>;

export const adminBrokerageDetailSchema = adminBrokerageItemSchema.extend({
  slug: z.string(),
  susepCode: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  zipCode: z.string().nullable(),
  street: z.string().nullable(),
  number: z.string().nullable(),
  complement: z.string().nullable(),
  district: z.string().nullable(),
  owner: z.object({ id: z.string(), name: z.string(), email: z.string() }).nullable(),
  counts: brokerageCountsSchema.extend({
    proposals: z.number().int(),
    policies: z.number().int(),
    claims: z.number().int(),
    deals: z.number().int(),
    pendingInvitations: z.number().int(),
  }),
  membersByRole: z.record(z.enum(TENANT_ROLES), z.number().int()),
  /** Última ação registrada na auditoria da corretora. */
  lastActivityAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
});
export type AdminBrokerageDetail = z.infer<typeof adminBrokerageDetailSchema>;

export const adminBrokerageUpdateBodySchema = z
  .object({
    status: brokerageStatusSchema.optional(),
    plan: planCodeSchema.optional(),
  })
  .strict()
  .refine((body) => body.status !== undefined || body.plan !== undefined, {
    message: 'Provide at least one field to change.',
  });
export type AdminBrokerageUpdateBody = z.infer<typeof adminBrokerageUpdateBodySchema>;

// ---------- Usuários ----------

export const adminUsersFilterSchema = z.object({
  /** Nome ou e-mail. */
  q: z.string().trim().min(1).max(100).optional(),
  brokerageId: z.uuid().optional(),
  /** Papel de plataforma. */
  role: platformRoleSchema.optional(),
  /** `true`: bloqueio em vigor; `false`: sem bloqueio (ou bloqueio vencido). */
  banned: booleanQuerySchema,
});
export type AdminUsersFilter = z.infer<typeof adminUsersFilterSchema>;

export const adminUserItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  role: platformRoleSchema,
  /** Bloqueio em vigor (um bloqueio vencido conta como desbloqueado). */
  banned: z.boolean(),
  banReason: z.string().nullable(),
  banExpires: z.iso.datetime().nullable(),
  memberships: z.array(
    z.object({
      brokerageId: z.uuid(),
      brokerageName: z.string(),
      role: z.string(),
    }),
  ),
  activeSessions: z.number().int(),
  createdAt: z.iso.datetime(),
});
export type AdminUserItem = z.infer<typeof adminUserItemSchema>;

export const adminUserBanBodySchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
    /** Fim do bloqueio; ausente ou `null` = por tempo indeterminado. Precisa estar no futuro. */
    expiresAt: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .strict();
export type AdminUserBanBody = z.infer<typeof adminUserBanBodySchema>;

// ---------- Entidades (somente leitura) ----------

export const ADMIN_ENTITIES = [
  'clients',
  'proposals',
  'policies',
  'endorsements',
  'claims',
  'renewals',
  'commissions',
  'deals',
  'agents',
  'producers',
  'insurers',
] as const;
export const adminEntitySchema = z.enum(ADMIN_ENTITIES);
export type AdminEntity = z.infer<typeof adminEntitySchema>;

export const ADMIN_ENTITY_LABELS: Record<AdminEntity, string> = {
  clients: 'Clientes',
  proposals: 'Propostas',
  policies: 'Apólices',
  endorsements: 'Endossos',
  claims: 'Sinistros',
  renewals: 'Renovações',
  commissions: 'Comissões',
  deals: 'Negociações',
  agents: 'Agentes',
  producers: 'Produtores',
  insurers: 'Seguradoras',
};

/** Status de negociação, derivado de `wonAt`/`lostAt` (a tabela não tem coluna de status). */
export const DEAL_STATUSES = ['OPEN', 'WON', 'LOST'] as const;

export const adminEntityParamsSchema = z.object({ entity: adminEntitySchema }).strict();

export const adminEntitiesFilterSchema = z
  .object({
    brokerageId: z.uuid().optional(),
    q: z.string().trim().min(1).max(100).optional(),
    /** Status da entidade (valores do enum de cada uma; inválido → 400). */
    status: z.string().trim().toUpperCase().max(40).optional(),
    /** Período sobre a data de criação (dias em America/Sao_Paulo). */
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
  })
  .refine(periodRefine, { message: PERIOD_MESSAGE, path: ['from'] });
export type AdminEntitiesFilter = z.infer<typeof adminEntitiesFilterSchema>;

export const adminEntityItemSchema = z.object({
  id: z.uuid(),
  entity: adminEntitySchema,
  brokerage: z.object({ id: z.uuid(), name: z.string() }),
  /** Identificação curta: número, nome ou título. */
  reference: z.string(),
  /** Contexto: cliente, apólice, seguradora... */
  description: z.string().nullable(),
  status: z.string().nullable(),
  /** Valor principal em reais (string decimal), quando a entidade tem um. */
  amount: z.string().nullable(),
  /** Data principal da entidade (vigência, ocorrência, vencimento...). */
  date: dateOnlySchema.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type AdminEntityItem = z.infer<typeof adminEntityItemSchema>;

// ---------- Auditoria global ----------

export const adminAuditLogsFilterSchema = z
  .object({
    brokerageId: z.uuid().optional(),
    action: z.string().trim().max(100).optional(),
    entityType: z.string().trim().max(60).optional(),
    entityId: z.string().trim().max(60).optional(),
    actorUserId: z.string().trim().min(1).max(60).optional(),
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
  })
  .refine(periodRefine, { message: PERIOD_MESSAGE, path: ['from'] });
export type AdminAuditLogsFilter = z.infer<typeof adminAuditLogsFilterSchema>;

export const adminAuditLogResponseSchema = auditLogResponseSchema.extend({
  /** `null` em ações de plataforma (sem corretora). */
  brokerage: z.object({ id: z.uuid(), name: z.string() }).nullable(),
});
export type AdminAuditLogResponse = z.infer<typeof adminAuditLogResponseSchema>;
