// Queries de comissões e repasses (PRD, seção 8.12). O tenant é aplicado pela extensão; o escopo de
// repasses (agent/producer só os próprios) é traduzido aqui.
import type { Prisma } from '../../generated/prisma/client.js';
import { NONE_WHERE, type PortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';
import type { Sort } from '../../shared/http/pagination.js';

/** Repasses visíveis: gestão vê todos; agente e produtor só os em que são o beneficiário. */
export function splitScopeWhere(scope: PortfolioScope): Prisma.CommissionSplitWhereInput {
  switch (scope.kind) {
    case 'all':
      return {};
    case 'agent':
      return { partnerId: scope.agentId };
    case 'producer':
      return { partnerId: scope.producerId };
    case 'none':
      return NONE_WHERE;
  }
}

const ref = { select: { id: true, name: true } } as const;

export const policyRefSelect = {
  id: true,
  policyNumber: true,
  client: ref,
  insurer: ref,
  line: { select: { id: true, code: true, name: true } },
  agent: ref,
  producer: ref,
} as const satisfies Prisma.PolicySelect;

export const splitSummarySelect = {
  id: true,
  kind: true,
  sharePercent: true,
  amount: true,
  status: true,
  paidAt: true,
  paymentReference: true,
  reversedAt: true,
  reversalReason: true,
  partner: { select: { id: true, name: true, kind: true } },
} as const satisfies Prisma.CommissionSplitSelect;

export const commissionSelect = {
  id: true,
  sourceKey: true,
  kind: true,
  status: true,
  policyId: true,
  baseAmount: true,
  ratePercent: true,
  amount: true,
  competenceDate: true,
  settledAt: true,
  settlementReference: true,
  cancelledAt: true,
  cancelReason: true,
  createdAt: true,
  updatedAt: true,
  policy: { select: policyRefSelect },
  installment: { select: { id: true, label: true } },
  endorsement: { select: { id: true, number: true } },
  splits: { select: splitSummarySelect, orderBy: { createdAt: 'asc' } },
} as const satisfies Prisma.CommissionSelect;

export type CommissionRow = Prisma.CommissionGetPayload<{ select: typeof commissionSelect }>;

export const splitSelect = {
  ...splitSummarySelect,
  commissionId: true,
  partnerId: true,
  createdAt: true,
  updatedAt: true,
  commission: {
    select: {
      id: true,
      kind: true,
      status: true,
      amount: true,
      ratePercent: true,
      competenceDate: true,
      settledAt: true,
      policy: { select: policyRefSelect },
    },
  },
} as const satisfies Prisma.CommissionSplitSelect;

export type SplitRow = Prisma.CommissionSplitGetPayload<{ select: typeof splitSelect }>;

// ---------- Geração ----------

/** Apólice com os percentuais congelados (C3) e os beneficiários. */
export function findPolicyForCommission(db: TenantClient, policyId: string) {
  return db.policy.findFirst({
    where: { id: policyId },
    select: {
      id: true,
      commissionRatePercent: true,
      agentId: true,
      agentSharePercent: true,
      producerId: true,
      producerSharePercent: true,
    },
  });
}

export function findBySourceKey(db: TenantClient, sourceKey: string) {
  return db.commission.findFirst({
    where: { sourceKey },
    select: { id: true, status: true },
  });
}

export function createCommission(
  db: TenantClient,
  data: Omit<Prisma.CommissionUncheckedCreateInput, 'brokerageId'>,
) {
  return db.commission.create({
    data: data as Prisma.CommissionUncheckedCreateInput,
    select: { id: true },
  });
}

export function createSplits(
  db: TenantClient,
  rows: Omit<Prisma.CommissionSplitCreateManyInput, 'brokerageId'>[],
) {
  if (rows.length === 0) return Promise.resolve({ count: 0 });
  return db.commissionSplit.createMany({ data: rows as Prisma.CommissionSplitCreateManyInput[] });
}

/** Comissão REGULAR ativa (não cancelada) da parcela. */
export function findActiveInstallmentCommission(db: TenantClient, installmentId: string) {
  return db.commission.findFirst({
    where: { installmentId, kind: 'REGULAR', status: { not: 'CANCELLED' } },
    select: { id: true, status: true, sourceKey: true, amount: true },
  });
}

/**
 * C8: comissão REGULAR PENDING → CANCELLED e os repasses PENDING → REVERSED. O `sourceKey` da
 * comissão cancelada ganha o sufixo `:cancelled:<id>` para liberar a chave da parcela: um novo
 * pagamento gera uma nova comissão, e a idempotência (C12) continua valendo para a ativa.
 */
export async function cancelPendingCommission(
  db: TenantClient,
  commission: { id: string; sourceKey: string },
  reason: string,
): Promise<boolean> {
  const now = new Date();
  const { count } = await db.commission.updateMany({
    where: { id: commission.id, status: 'PENDING' },
    data: {
      status: 'CANCELLED',
      cancelledAt: now,
      cancelReason: reason,
      sourceKey: `${commission.sourceKey}:cancelled:${commission.id}`,
    },
  });
  if (count === 0) return false;
  await db.commissionSplit.updateMany({
    where: { commissionId: commission.id, status: 'PENDING' },
    data: { status: 'REVERSED', reversedAt: now, reversalReason: reason },
  });
  return true;
}

// ---------- Comissões ----------

export interface CommissionListFilter {
  status?: Prisma.CommissionWhereInput['status'];
  kind?: Prisma.CommissionWhereInput['kind'];
  insurerId?: string;
  policyId?: string;
  producerId?: string;
  agentId?: string;
  competenceFrom?: Date;
  competenceTo?: Date;
}

function competenceWhere(from?: Date, to?: Date): Prisma.CommissionWhereInput {
  return from || to ? { competenceDate: { gte: from, lte: to } } : {};
}

function commissionWhere(filter: CommissionListFilter): Prisma.CommissionWhereInput {
  const policy: Prisma.PolicyWhereInput = {
    ...(filter.insurerId ? { insurerId: filter.insurerId } : {}),
    ...(filter.producerId ? { producerId: filter.producerId } : {}),
    ...(filter.agentId ? { agentId: filter.agentId } : {}),
  };
  return {
    AND: [
      filter.status ? { status: filter.status } : {},
      filter.kind ? { kind: filter.kind } : {},
      filter.policyId ? { policyId: filter.policyId } : {},
      Object.keys(policy).length > 0 ? { policy } : {},
      competenceWhere(filter.competenceFrom, filter.competenceTo),
    ],
  };
}

export function listCommissions(
  db: TenantClient,
  filter: CommissionListFilter,
  sort: Sort<'competenceDate' | 'createdAt' | 'amount'>,
  page: { skip: number; take: number },
) {
  const where = commissionWhere(filter);
  return Promise.all([
    db.commission.findMany({
      where,
      select: commissionSelect,
      orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
      ...page,
    }),
    db.commission.count({ where }),
  ]);
}

export function findCommission(db: TenantClient, id: string) {
  return db.commission.findFirst({ where: { id }, select: commissionSelect });
}

export async function updateCommissionIfStatus(
  db: TenantClient,
  id: string,
  status: 'PENDING',
  data: Prisma.CommissionUncheckedUpdateManyInput,
): Promise<boolean> {
  const { count } = await db.commission.updateMany({ where: { id, status }, data });
  return count === 1;
}

/** Somas por tipo e status no período de competência (comissões canceladas ficam de fora). */
export function sumByKindAndStatus(db: TenantClient, from?: Date, to?: Date) {
  return db.commission.groupBy({
    by: ['kind', 'status'],
    where: { AND: [{ status: { not: 'CANCELLED' } }, competenceWhere(from, to)] },
    _sum: { amount: true },
  });
}

/** Parcelas em aberto (base da comissão prevista, C15) com a taxa congelada da apólice. */
export function openInstallmentsForForecast(db: TenantClient, from?: Date, to?: Date) {
  return db.policyInstallment.findMany({
    where: {
      status: { in: ['PENDING', 'OVERDUE'] },
      ...(from || to ? { dueDate: { gte: from, lte: to } } : {}),
    },
    select: { netAmount: true, policy: { select: { commissionRatePercent: true } } },
  });
}

// ---------- Repasses ----------

export interface SplitListFilter {
  status?: Prisma.CommissionSplitWhereInput['status'];
  kind?: Prisma.CommissionSplitWhereInput['kind'];
  partnerId?: string;
  partnerKind?: 'AGENT' | 'PRODUCER';
  policyId?: string;
  from?: Date;
  to?: Date;
}

export function splitWhere(
  scope: PortfolioScope,
  filter: SplitListFilter,
): Prisma.CommissionSplitWhereInput {
  const commission: Prisma.CommissionWhereInput = {
    ...(filter.policyId ? { policyId: filter.policyId } : {}),
    ...(filter.from || filter.to ? { competenceDate: { gte: filter.from, lte: filter.to } } : {}),
  };
  return {
    AND: [
      splitScopeWhere(scope),
      filter.status ? { status: filter.status } : {},
      filter.kind ? { kind: filter.kind } : {},
      filter.partnerId ? { partnerId: filter.partnerId } : {},
      filter.partnerKind ? { partner: { kind: filter.partnerKind } } : {},
      Object.keys(commission).length > 0 ? { commission } : {},
    ],
  };
}

const SPLIT_ORDER: Record<
  'competenceDate' | 'createdAt' | 'amount',
  (direction: 'asc' | 'desc') => Prisma.CommissionSplitOrderByWithRelationInput
> = {
  competenceDate: (direction) => ({ commission: { competenceDate: direction } }),
  createdAt: (direction) => ({ createdAt: direction }),
  amount: (direction) => ({ amount: direction }),
};

export function listSplits(
  db: TenantClient,
  where: Prisma.CommissionSplitWhereInput,
  sort: Sort<'competenceDate' | 'createdAt' | 'amount'>,
  page: { skip: number; take: number },
) {
  return Promise.all([
    db.commissionSplit.findMany({
      where,
      select: splitSelect,
      orderBy: [SPLIT_ORDER[sort.field](sort.direction), { id: sort.direction }],
      ...page,
    }),
    db.commissionSplit.count({ where }),
  ]);
}

/** Somas para os totais da listagem, separando REGULAR pendente por status da comissão. */
export function sumSplits(db: TenantClient, where: Prisma.CommissionSplitWhereInput) {
  return Promise.all([
    db.commissionSplit.groupBy({
      by: ['kind', 'status'],
      where,
      _sum: { amount: true },
    }),
    db.commissionSplit.aggregate({
      where: {
        AND: [where, { kind: 'REGULAR', status: 'PENDING', commission: { status: 'SETTLED' } }],
      },
      _sum: { amount: true },
    }),
  ]);
}

export function findSplit(db: TenantClient, id: string, scope: PortfolioScope) {
  return db.commissionSplit.findFirst({
    where: { AND: [{ id }, splitScopeWhere(scope)] },
    select: splitSelect,
  });
}

export function findSplitsByIds(db: TenantClient, ids: readonly string[]) {
  return db.commissionSplit.findMany({
    where: { id: { in: [...ids] } },
    select: splitSelect,
    orderBy: [{ commission: { competenceDate: 'asc' } }, { id: 'asc' }],
  });
}

/** PENDING → PAID só se o repasse ainda estiver pendente (corrida → menos linhas). */
export async function markSplitsPaid(
  db: TenantClient,
  ids: readonly string[],
  paidAt: Date,
  reference: string | null,
): Promise<number> {
  const { count } = await db.commissionSplit.updateMany({
    where: { id: { in: [...ids] }, status: 'PENDING' },
    data: { status: 'PAID', paidAt, paymentReference: reference },
  });
  return count;
}
