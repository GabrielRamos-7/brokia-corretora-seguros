// Auditoria (PRD, seção 8.20). Sempre gravada na MESMA transação da mutação auditada.
// NUNCA grava senhas, tokens, storageKey, conteúdo de anexos ou mensagens de chat.
import type { Prisma } from '../../generated/prisma/client.js';
import type { BasePrisma } from '../db/base-prisma.js';
import type { TenantTx } from '../db/tenant-prisma.js';
import type { PlatformContext, RequestContext } from '../context/request-context.js';

export type AuditActorType = 'user' | 'system' | 'superadmin';

export interface AuditEntry {
  /** Ex.: `client.update`, `policy.cancel`, `member.role_change`. */
  action: string;
  entityType: string;
  entityId?: string | null;
  /** Estado anterior; só os campos alterados são gravados. */
  before?: Record<string, unknown> | null;
  /** Estado posterior; só os campos alterados são gravados. */
  after?: Record<string, unknown> | null;
}

/** Chaves nunca gravadas, em qualquer nível (comparação sem diferenciar maiúsculas). */
const SENSITIVE_KEYS = new Set(
  [
    'password',
    'newPassword',
    'currentPassword',
    'token',
    'accessToken',
    'refreshToken',
    'idToken',
    'secret',
    'storageKey',
    'content',
    'apiKey',
  ].map((k) => k.toLowerCase()),
);

const REDACTED = '[REDACTED]';

/** Converte para JSON estável: Decimal → string, Date → ISO, remove chaves sensíveis. */
function sanitize(value: unknown, depth = 0): Prisma.InputJsonValue | null {
  if (value === null || value === undefined) return null;
  if (depth > 5) return '[...]';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  // Decimal (decimal.js / Prisma.Decimal) e afins com toJSON.
  if (typeof value === 'object' && 'toJSON' in value && typeof value.toJSON === 'function') {
    return sanitize((value as { toJSON(): unknown }).toJSON(), depth + 1);
  }
  if (Array.isArray(value)) return value.map((v) => sanitize(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, Prisma.InputJsonValue | null> = {};
    for (const [key, v] of Object.entries(value)) {
      out[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? REDACTED : sanitize(v, depth + 1);
    }
    return out;
  }
  return null;
}

/** `{ before, after }` só com os campos que mudaram; `null` se nada mudou e não há dados. */
export function computeChanges(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
): Prisma.InputJsonValue | undefined {
  const b = before ? (sanitize(before) as Record<string, unknown>) : null;
  const a = after ? (sanitize(after) as Record<string, unknown>) : null;
  if (!b && !a) return undefined;
  if (!b || !a)
    return {
      before: (b ?? null) as Prisma.InputJsonValue,
      after: (a ?? null) as Prisma.InputJsonValue,
    };

  const keys = new Set([...Object.keys(b), ...Object.keys(a)]);
  const changedBefore: Record<string, unknown> = {};
  const changedAfter: Record<string, unknown> = {};
  for (const key of keys) {
    if (JSON.stringify(b[key]) !== JSON.stringify(a[key])) {
      changedBefore[key] = b[key] ?? null;
      changedAfter[key] = a[key] ?? null;
    }
  }
  if (Object.keys(changedAfter).length === 0) return undefined;
  return {
    before: changedBefore as Prisma.InputJsonValue,
    after: changedAfter as Prisma.InputJsonValue,
  };
}

type AuditWriter = Pick<BasePrisma, 'auditLog'> | Pick<Prisma.TransactionClient, 'auditLog'>;

export const audit = {
  /**
   * Auditoria de uma ação de tenant, dentro da transação do serviço. Aceita a transação do
   * cliente de tenant ou a do cliente base (serviços de membros, convites e corretora, que lidam
   * com models sem tenant): o `brokerageId` sempre vem do contexto.
   */
  async record(
    tx: TenantTx | Prisma.TransactionClient,
    ctx: RequestContext,
    entry: AuditEntry,
  ): Promise<void> {
    await (tx as Pick<BasePrisma, 'auditLog'>).auditLog.create({
      data: {
        brokerageId: ctx.brokerageId,
        actorType: ctx.actor === 'system' ? 'system' : 'user',
        actorUserId: ctx.userId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        changes: computeChanges(entry.before, entry.after),
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      },
    });
  },

  /**
   * Auditoria de plataforma (superadmin, login, cadastro). Quem chama usa basePrisma ou a
   * transação dele, marcada com `// PLATFORM-SCOPE:`.
   */
  async recordPlatform(
    tx: AuditWriter,
    input: AuditEntry & {
      actorType: AuditActorType;
      actorUserId: string | null;
      brokerageId?: string | null;
      ip?: string | null;
      userAgent?: string | null;
      requestId?: string | null;
    },
  ): Promise<void> {
    await (tx as Pick<BasePrisma, 'auditLog'>).auditLog.create({
      data: {
        brokerageId: input.brokerageId ?? null,
        actorType: input.actorType,
        actorUserId: input.actorUserId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        changes: computeChanges(input.before, input.after),
        ip: input.ip ?? null,
        userAgent: input.userAgent ?? null,
        requestId: input.requestId ?? null,
      },
    });
  },

  /** Atalho para ações do superadmin a partir do PlatformContext. */
  async recordSuperadmin(
    tx: AuditWriter,
    ctx: PlatformContext,
    entry: AuditEntry & { brokerageId?: string | null },
  ): Promise<void> {
    await audit.recordPlatform(tx, {
      ...entry,
      actorType: 'superadmin',
      actorUserId: ctx.userId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });
  },
};
