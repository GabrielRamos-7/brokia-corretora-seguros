// Prisma Client Extension de tenant (PRD, seção 5.4.3). Fail closed: sem brokerageId, nada acontece.
import type { Prisma } from '../../generated/prisma/client.js';
import { basePrisma } from './base-prisma.js';
import { TenantRequiredError } from '../errors/domain-errors.js';

export const TENANT_MODELS = new Set<Prisma.ModelName>([
  'BrokerageSequence',
  'Client',
  'Insurer',
  'InsuranceLine',
  'Coverage',
  'Partner',
  'CoveredItem',
  'Proposal',
  'ProposalItem',
  'Policy',
  'PolicyItem',
  'PolicyInstallment',
  'Endorsement',
  'Claim',
  'ClaimHistory',
  'Renewal',
  'Commission',
  'CommissionSplit',
  'PipelineStage',
  'Deal',
  'DealActivity',
  'Attachment',
  'ReportExport',
  'Notification',
  'ChatSession',
  'ChatMessage',
  'AiSummary',
  'AuditLog',
]);

const WHERE_OPS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'delete',
  'deleteMany',
  'upsert',
]);

type Args = Record<string, unknown> & {
  where?: Record<string, unknown>;
  data?: unknown;
  create?: Record<string, unknown>;
};

function assertSameTenant(value: unknown, brokerageId: string) {
  if (value !== undefined && value !== brokerageId) {
    throw new Error('brokerageId differs from the context.');
  }
}

function createTenantClient(brokerageId: string) {
  return basePrisma.$extends({
    name: 'tenant-scope',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!TENANT_MODELS.has(model as Prisma.ModelName)) {
            throw new Error(`Model ${model} cannot be accessed by the tenant client.`);
          }
          const a = (args ?? {}) as Args;

          if (
            (operation === 'update' || operation === 'updateMany' || operation === 'upsert') &&
            hasBrokerageIdChange(operation === 'upsert' ? a['update'] : a.data)
          ) {
            throw new Error('Changing brokerageId is forbidden.');
          }
          if (operation === 'updateManyAndReturn' && hasBrokerageIdChange(a.data)) {
            throw new Error('Changing brokerageId is forbidden.');
          }
          if (WHERE_OPS.has(operation)) {
            a.where = { ...(a.where ?? {}), brokerageId };
          }
          if (operation === 'create' || operation === 'upsert') {
            const key = operation === 'create' ? 'data' : 'create';
            const payload = (a[key] ?? {}) as Record<string, unknown>;
            assertSameTenant(payload['brokerageId'], brokerageId);
            a[key] = { ...payload, brokerageId };
          }
          if (operation === 'createMany' || operation === 'createManyAndReturn') {
            const rows = (Array.isArray(a.data) ? a.data : [a.data]) as Record<string, unknown>[];
            rows.forEach((r) => assertSameTenant(r['brokerageId'], brokerageId));
            a.data = rows.map((r) => ({ ...r, brokerageId }));
          }
          return query(a as typeof args);
        },
      },
    },
  });
}

function hasBrokerageIdChange(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false;
  const rows = Array.isArray(data) ? data : [data];
  return rows.some((r) => r && typeof r === 'object' && 'brokerageId' in r);
}

export type TenantDb = ReturnType<typeof createTenantClient>;

// Cache LRU (máx. 200 corretoras) para não recriar a extensão a cada requisição.
const CACHE_LIMIT = 200;
const cache = new Map<string, TenantDb>();

export function getTenantPrisma(ctx: { brokerageId: string | null | undefined }): TenantDb {
  const brokerageId = ctx?.brokerageId;
  if (!brokerageId) throw new TenantRequiredError();

  const cached = cache.get(brokerageId);
  if (cached) {
    cache.delete(brokerageId);
    cache.set(brokerageId, cached);
    return cached;
  }
  const client = createTenantClient(brokerageId);
  cache.set(brokerageId, client);
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return client;
}

/** Cliente de transação herdado de um TenantDb (`tenantDb.$transaction(async (tx) => ...)`). */
export type TenantTx = Parameters<Parameters<TenantDb['$transaction']>[0]>[0];

/** Cliente com tenant ou a transação dele: o que os repositórios de negócio recebem. */
export type TenantClient = TenantDb | TenantTx;
