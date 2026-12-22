// Queries de endossos (PRD, seção 8.9). O tenant é aplicado pela extensão; o escopo de carteira é o
// da apólice do endosso.
import type { Prisma } from '../../generated/prisma/client.js';
import type { PortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';
import { policyScopeWhere } from '../policies/policies.repository.js';

export const endorsementSelect = {
  id: true,
  policyId: true,
  number: true,
  insurerEndorsementNumber: true,
  type: true,
  status: true,
  description: true,
  effectiveDate: true,
  requestedAt: true,
  issueDate: true,
  premiumDelta: true,
  iofDelta: true,
  totalDelta: true,
  installmentsCount: true,
  firstDueDate: true,
  changes: true,
  rejectionReason: true,
  cancellationReason: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  policy: {
    select: {
      id: true,
      policyNumber: true,
      status: true,
      client: { select: { id: true, name: true } },
    },
  },
} as const satisfies Prisma.EndorsementSelect;

export type EndorsementRow = Prisma.EndorsementGetPayload<{ select: typeof endorsementSelect }>;

export interface EndorsementListFilter {
  policyId?: string;
  status?: Prisma.EndorsementWhereInput['status'];
  type?: Prisma.EndorsementWhereInput['type'];
  effectiveDateFrom?: Date;
  effectiveDateTo?: Date;
}

export function listEndorsements(
  db: TenantClient,
  scope: PortfolioScope,
  filter: EndorsementListFilter,
  page: { skip: number; take: number },
) {
  const where: Prisma.EndorsementWhereInput = {
    AND: [
      { policy: policyScopeWhere(scope) },
      filter.policyId ? { policyId: filter.policyId } : {},
      filter.status ? { status: filter.status } : {},
      filter.type ? { type: filter.type } : {},
      filter.effectiveDateFrom || filter.effectiveDateTo
        ? { effectiveDate: { gte: filter.effectiveDateFrom, lte: filter.effectiveDateTo } }
        : {},
    ],
  };
  return Promise.all([
    db.endorsement.findMany({
      where,
      select: endorsementSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...page,
    }),
    db.endorsement.count({ where }),
  ]);
}

export function findEndorsement(db: TenantClient, id: string, scope: PortfolioScope) {
  return db.endorsement.findFirst({
    where: { id, policy: policyScopeWhere(scope) },
    select: endorsementSelect,
  });
}

/** Apólice com o que as regras do endosso precisam: vigência, ramo e itens. */
export function findPolicyForEndorsement(
  db: TenantClient,
  policyId: string,
  scope: PortfolioScope,
) {
  return db.policy.findFirst({
    where: { AND: [{ id: policyId }, policyScopeWhere(scope)] },
    select: {
      id: true,
      policyNumber: true,
      status: true,
      clientId: true,
      lineId: true,
      startDate: true,
      endDate: true,
      line: { select: { iofRatePercent: true } },
      items: {
        select: {
          id: true,
          coveredItemId: true,
          status: true,
          coverages: true,
          coveredItem: { select: { description: true } },
        },
      },
    },
  });
}

export type EndorsementPolicy = NonNullable<Awaited<ReturnType<typeof findPolicyForEndorsement>>>;

/** Próximo número interno do endosso na apólice. */
export async function nextNumber(db: TenantClient, policyId: string): Promise<number> {
  const result = await db.endorsement.aggregate({ where: { policyId }, _max: { number: true } });
  return (result._max.number ?? 0) + 1;
}

export function createEndorsement(
  db: TenantClient,
  data: Omit<Prisma.EndorsementUncheckedCreateInput, 'brokerageId'>,
) {
  return db.endorsement.create({
    data: data as Prisma.EndorsementUncheckedCreateInput,
    select: { id: true },
  });
}

/** Atualiza só se o endosso ainda estiver num dos status esperados (corrida → `false`). */
export async function updateEndorsementIfStatus(
  db: TenantClient,
  id: string,
  statuses: ('DRAFT' | 'REQUESTED')[],
  data: Prisma.EndorsementUncheckedUpdateManyInput,
): Promise<boolean> {
  const { count } = await db.endorsement.updateMany({
    where: { id, status: { in: statuses } },
    data,
  });
  return count === 1;
}

export function findByInsurerNumber(
  db: TenantClient,
  policyId: string,
  insurerEndorsementNumber: string,
) {
  return db.endorsement.findFirst({
    where: { policyId, insurerEndorsementNumber },
    select: { id: true },
  });
}

/**
 * Trava a apólice até o fim da transação e confirma que ela segue `ACTIVE`. A emissão de dois
 * endossos (ou emissão e cancelamento) da mesma apólice fica em série.
 */
export async function lockActivePolicy(db: TenantClient, policyId: string): Promise<boolean> {
  const { count } = await db.policy.updateMany({
    where: { id: policyId, status: 'ACTIVE' },
    data: { updatedAt: new Date() },
  });
  return count === 1;
}

/** Soma do prêmio líquido das parcelas pagas da apólice. */
export async function paidNetAmount(db: TenantClient, policyId: string) {
  const result = await db.policyInstallment.aggregate({
    where: { policyId, status: 'PAID' },
    _sum: { netAmount: true },
  });
  return result._sum.netAmount;
}

/** Soma (negativa) das restituições já emitidas por endosso na apólice. */
export async function issuedRefunds(db: TenantClient, policyId: string) {
  const result = await db.endorsement.aggregate({
    where: { policyId, status: 'ISSUED', premiumDelta: { lt: 0 } },
    _sum: { premiumDelta: true },
  });
  return result._sum.premiumDelta;
}

export function findCoveredItemRef(db: TenantClient, id: string) {
  return db.coveredItem.findFirst({
    where: { id },
    select: { id: true, clientId: true, status: true, description: true },
  });
}

// ---------- Efeitos da emissão ----------

export function createPolicyItem(
  db: TenantClient,
  data: Omit<Prisma.PolicyItemUncheckedCreateInput, 'brokerageId'>,
) {
  return db.policyItem.create({
    data: data as Prisma.PolicyItemUncheckedCreateInput,
    select: { id: true },
  });
}

/** Atualiza o item só se ele ainda estiver no status esperado (corrida → `false`). */
export async function updatePolicyItemIfStatus(
  db: TenantClient,
  id: string,
  status: 'ACTIVE' | 'EXCLUDED',
  data: Prisma.PolicyItemUncheckedUpdateManyInput,
): Promise<boolean> {
  const { count } = await db.policyItem.updateMany({ where: { id, status }, data });
  return count === 1;
}

export function countActiveItems(db: TenantClient, policyId: string) {
  return db.policyItem.count({ where: { policyId, status: 'ACTIVE' } });
}

export async function maxInstallmentSequence(db: TenantClient, policyId: string): Promise<number> {
  const result = await db.policyInstallment.aggregate({
    where: { policyId },
    _max: { sequence: true },
  });
  return result._max.sequence ?? 0;
}
