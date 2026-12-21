/**
 * Fonte única das permissões (PRD, seção 2.3).
 *
 * Usada por: (a) plugin `organization` do Better Auth na API; (b) `assertCan` na camada de serviço;
 * (c) frontend, só para esconder botões. A decisão final é sempre da API.
 *
 * "Própria" na matriz significa: o papel TEM a ação, e o serviço restringe os registros pelo
 * escopo de carteira (`buildPortfolioScope`). Regras de registro (ex.: "só as que criou",
 * "admin não altera o dono") também ficam no serviço, não aqui.
 */
import { createAccessControl } from 'better-auth/plugins/access';

export const statements = {
  // Nomes `organization`, `member` e `invitation` são os que o plugin organization consulta.
  organization: ['read', 'update', 'delete'],
  member: ['read', 'create', 'update', 'delete', 'transfer-ownership'],
  invitation: ['read', 'create', 'cancel', 'resend'],
  client: ['read', 'create', 'update', 'delete'],
  insurer: ['read', 'create', 'update', 'delete'], // seguradoras, ramos e coberturas
  coveredItem: ['read', 'create', 'update', 'delete'],
  proposal: ['read', 'create', 'update', 'submit', 'approve', 'reject', 'cancel', 'delete'],
  policy: ['read', 'create', 'update', 'cancel'],
  installment: ['read', 'pay'],
  endorsement: ['read', 'create', 'update', 'issue'],
  claim: ['read', 'create', 'add-note', 'update'],
  renewal: ['read', 'start-proposal', 'create', 'assign', 'mark-lost'],
  agent: ['read', 'create', 'update', 'deactivate'],
  producer: ['read', 'create', 'update', 'deactivate'],
  commission: ['read', 'settle', 'generate'],
  commissionSplit: ['read', 'mark-paid'],
  pipeline: ['read', 'create', 'update', 'reorder', 'delete'],
  deal: ['read', 'create', 'update', 'move', 'delete'],
  attachment: ['delete', 'delete-any'], // listar/baixar/enviar herdam do registro dono
  dashboard: ['read', 'view-commissions'],
  report: ['portfolio', 'commissions', 'splits'],
  ai: ['summary', 'chat'],
  notification: ['read'],
  auditLog: ['read'],
} as const;

export const ac = createAccessControl(statements);

export type Statements = typeof statements;
export type Resource = keyof Statements;
export type Action<R extends Resource> = Statements[R][number];
export type PermissionMap = { [R in Resource]?: readonly Action<R>[] };

/** Tudo de todos os recursos (usado por owner e como base). */
const all = statements;

/** Ações comuns a toda a operação (owner, admin, manager). */
const management = {
  organization: ['read'],
  member: ['read'],
  client: all.client,
  insurer: all.insurer,
  coveredItem: all.coveredItem,
  proposal: all.proposal,
  policy: all.policy,
  installment: all.installment,
  endorsement: all.endorsement,
  claim: all.claim,
  renewal: all.renewal,
  agent: all.agent,
  producer: all.producer,
  commission: all.commission,
  commissionSplit: all.commissionSplit,
  pipeline: all.pipeline,
  deal: all.deal,
  attachment: all.attachment,
  dashboard: all.dashboard,
  report: all.report,
  ai: all.ai,
  notification: all.notification,
} as const;

/** Ações de carteira própria (agent e producer); o escopo é aplicado no serviço. */
const portfolio = {
  organization: ['read'],
  client: ['read', 'create', 'update'],
  insurer: ['read'],
  coveredItem: ['read', 'create', 'update'],
  proposal: ['read', 'create', 'update', 'submit', 'delete'],
  policy: ['read'],
  installment: ['read'],
  endorsement: ['read'],
  claim: ['read', 'create', 'add-note'],
  renewal: ['read', 'start-proposal'],
  commissionSplit: ['read'],
  pipeline: ['read'],
  deal: ['read', 'create', 'update', 'move'],
  attachment: ['delete'],
  dashboard: ['read'],
  report: ['portfolio', 'splits'],
  ai: all.ai,
  notification: all.notification,
} as const;

const owner = ac.newRole({
  ...management,
  organization: ['read', 'update'],
  member: ['read', 'create', 'update', 'delete', 'transfer-ownership'],
  invitation: all.invitation,
  auditLog: ['read'],
});

const admin = ac.newRole({
  ...management,
  organization: ['read', 'update'],
  member: ['read', 'create', 'update', 'delete'],
  invitation: all.invitation,
  auditLog: ['read'],
});

const manager = ac.newRole(management);

const staff = ac.newRole({
  organization: ['read'],
  client: ['read', 'create', 'update'],
  insurer: ['read'],
  coveredItem: all.coveredItem,
  proposal: all.proposal,
  policy: ['read', 'create', 'update'],
  installment: all.installment,
  endorsement: all.endorsement,
  claim: all.claim,
  renewal: all.renewal,
  agent: ['read'],
  producer: ['read'],
  pipeline: ['read'],
  deal: ['read', 'create', 'update', 'move'],
  attachment: ['delete'],
  dashboard: ['read'],
  report: ['portfolio'],
  ai: all.ai,
  notification: all.notification,
});

const agent = ac.newRole({ ...portfolio, agent: ['read'], producer: ['read'] });

const producer = ac.newRole({ ...portfolio, producer: ['read'] });

export const roles = { owner, admin, manager, staff, agent, producer } as const;

export const TENANT_ROLES = ['owner', 'admin', 'manager', 'staff', 'agent', 'producer'] as const;
export type TenantRole = (typeof TENANT_ROLES)[number];

export function isTenantRole(value: unknown): value is TenantRole {
  return typeof value === 'string' && (TENANT_ROLES as readonly string[]).includes(value);
}

/** Rótulos em pt-BR para exibição (e-mails, telas). */
export const ROLE_LABELS: Record<TenantRole, string> = {
  owner: 'Proprietário',
  admin: 'Administrador',
  manager: 'Gerente',
  staff: 'Operacional',
  agent: 'Agente',
  producer: 'Produtor',
};

/** O papel tem a ação no recurso? (sem escopo de carteira nem regras de registro). */
export function roleCan<R extends Resource>(
  role: TenantRole,
  resource: R,
  action: Action<R>,
): boolean {
  const granted = roles[role].statements as Record<string, readonly string[] | undefined>;
  return granted[resource]?.includes(action) ?? false;
}

/** Mapa de permissões do papel, para o frontend esconder botões (`GET /api/v1/me`). */
export function permissionsFor(role: TenantRole): PermissionMap {
  return roles[role].statements as PermissionMap;
}
