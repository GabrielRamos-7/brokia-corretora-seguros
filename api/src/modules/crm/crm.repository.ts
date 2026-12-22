// Acesso a dados do CRM: etapas, negociações e atividades. Sempre pelo cliente de tenant; o escopo
// de carteira chega pronto em `where` (dealScopeWhere, PRD seção 5.4.4).
import type { Prisma } from '../../generated/prisma/client.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';
import type { Sort } from '../../shared/http/pagination.js';

// ---------- Etapas ----------

export const stageSelect = {
  id: true,
  name: true,
  color: true,
  kind: true,
  position: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PipelineStageSelect;

export type StageRow = Prisma.PipelineStageGetPayload<{ select: typeof stageSelect }>;

export function listStages(db: TenantClient) {
  return db.pipelineStage.findMany({
    select: stageSelect,
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
  });
}

export function findStage(db: TenantClient, id: string) {
  return db.pipelineStage.findFirst({ where: { id }, select: stageSelect });
}

/** Etapa com o mesmo nome (sem diferenciar maiúsculas), fora `exceptId`. */
export function findStageByName(db: TenantClient, name: string, exceptId?: string) {
  return db.pipelineStage.findFirst({
    where: {
      name: { equals: name, mode: 'insensitive' },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
}

export function createStage(
  db: TenantClient,
  data: { name: string; color: string; position: number },
) {
  return db.pipelineStage.create({
    data: { ...data, kind: 'OPEN' } as Prisma.PipelineStageUncheckedCreateInput,
    select: stageSelect,
  });
}

export function updateStage(db: TenantClient, id: string, data: { name?: string; color?: string }) {
  return db.pipelineStage.update({ where: { id }, data, select: stageSelect });
}

/** Grava `position` 0..n−1 na ordem dada. */
export async function setStagePositions(db: TenantClient, stageIds: readonly string[]) {
  for (const [position, id] of stageIds.entries()) {
    await db.pipelineStage.updateMany({ where: { id }, data: { position } });
  }
}

export function deleteStage(db: TenantClient, id: string) {
  return db.pipelineStage.deleteMany({ where: { id } });
}

/** Negociações por etapa, dentro do `where` (escopo e filtros). */
export async function countDealsByStage(
  db: TenantClient,
  where: Prisma.DealWhereInput,
): Promise<Map<string, { count: number; expectedPremium: Prisma.Decimal | null }>> {
  const groups = await db.deal.groupBy({
    by: ['stageId'],
    where,
    _count: { _all: true },
    _sum: { expectedPremium: true },
  });
  return new Map(
    groups.map((group) => [
      group.stageId,
      { count: group._count._all, expectedPremium: group._sum.expectedPremium },
    ]),
  );
}

/**
 * Trava transacional (advisory lock) até o fim da transação. Chaves:
 * - `column:<stageId>`: moves, criações no fim da coluna e exclusão da etapa ficam em fila, e a
 *   ordem dos cards não se embaralha (PRD, critério de aceite);
 * - `pipeline`: criação, reordenação e exclusão de etapas (limite de 12, ao menos uma aberta).
 */
export async function lock(tx: TenantClient, brokerageId: string, key: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`crm:${brokerageId}:${key}`}, 0))`;
}

// ---------- Negociações ----------

const partnerRef = { select: { id: true, name: true } } as const;

export const dealCardSelect = {
  id: true,
  title: true,
  stageId: true,
  position: true,
  leadName: true,
  expectedPremium: true,
  expectedCloseDate: true,
  ownerUserId: true,
  wonAt: true,
  lostAt: true,
  createdAt: true,
  updatedAt: true,
  stage: { select: { id: true, name: true, color: true, kind: true } },
  client: { select: { id: true, name: true } },
  line: { select: { id: true, name: true } },
  insurer: { select: { id: true, name: true } },
  agent: partnerRef,
  producer: partnerRef,
  proposal: { select: { id: true } },
  _count: { select: { activities: { where: { type: 'TASK', completedAt: null } } } },
} satisfies Prisma.DealSelect;

export type DealCardRow = Prisma.DealGetPayload<{ select: typeof dealCardSelect }>;

export const dealDetailSelect = {
  ...dealCardSelect,
  clientId: true,
  lineId: true,
  insurerId: true,
  agentId: true,
  producerId: true,
  leadEmail: true,
  leadPhone: true,
  lostReason: true,
  notes: true,
  createdById: true,
  proposal: { select: { id: true, number: true, status: true } },
} satisfies Prisma.DealSelect;

export type DealDetailRow = Prisma.DealGetPayload<{ select: typeof dealDetailSelect }>;

export interface DealListFilter {
  q?: string;
  stageId?: string;
  status?: 'OPEN' | 'WON' | 'LOST';
  clientId?: string;
  producerId?: string;
  ownerUserId?: string;
  expectedCloseFrom?: Date;
  expectedCloseTo?: Date;
}

export function dealFilterWhere(filter: DealListFilter): Prisma.DealWhereInput {
  return {
    AND: [
      filter.stageId ? { stageId: filter.stageId } : {},
      filter.status ? { stage: { kind: filter.status } } : {},
      filter.clientId ? { clientId: filter.clientId } : {},
      filter.producerId ? { producerId: filter.producerId } : {},
      filter.ownerUserId ? { ownerUserId: filter.ownerUserId } : {},
      filter.expectedCloseFrom || filter.expectedCloseTo
        ? { expectedCloseDate: { gte: filter.expectedCloseFrom, lte: filter.expectedCloseTo } }
        : {},
      filter.q
        ? {
            OR: [
              { title: { contains: filter.q, mode: 'insensitive' } },
              { leadName: { contains: filter.q, mode: 'insensitive' } },
              { client: { name: { contains: filter.q, mode: 'insensitive' } } },
            ],
          }
        : {},
    ],
  };
}

type DealSortField = 'createdAt' | 'updatedAt' | 'expectedCloseDate' | 'expectedPremium' | 'title';

function dealOrderBy(sort: Sort<DealSortField>): Prisma.DealOrderByWithRelationInput[] {
  const nullable = sort.field === 'expectedCloseDate' || sort.field === 'expectedPremium';
  return [
    nullable
      ? { [sort.field]: { sort: sort.direction, nulls: 'last' } }
      : { [sort.field]: sort.direction },
    { id: sort.direction },
  ];
}

export function listDeals(
  db: TenantClient,
  where: Prisma.DealWhereInput,
  sort: Sort<DealSortField>,
  page: { skip: number; take: number },
) {
  return Promise.all([
    db.deal.findMany({ where, select: dealCardSelect, orderBy: dealOrderBy(sort), ...page }),
    db.deal.count({ where }),
  ]);
}

/** Primeiros cards de uma coluna, na ordem do quadro. */
export function listColumnCards(
  db: TenantClient,
  where: Prisma.DealWhereInput,
  stageId: string,
  take: number,
) {
  return db.deal.findMany({
    where: { AND: [where, { stageId }] },
    select: dealCardSelect,
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
    take,
  });
}

export function findDeal(db: TenantClient, id: string, scopeWhere: Prisma.DealWhereInput) {
  return db.deal.findFirst({
    where: { AND: [{ id }, scopeWhere] },
    select: dealDetailSelect,
  });
}

export function findDealCard(db: TenantClient, id: string) {
  return db.deal.findFirst({ where: { id }, select: dealCardSelect });
}

/** Todos os cards da coluna (fora `exceptId`), na ordem: base do cálculo de posição. */
export function columnPositions(db: TenantClient, stageId: string, exceptId?: string) {
  return db.deal.findMany({
    where: { stageId, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true, position: true },
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
  });
}

export async function lastPosition(db: TenantClient, stageId: string): Promise<number | null> {
  const result = await db.deal.aggregate({ where: { stageId }, _max: { position: true } });
  return result._max.position;
}

export async function setDealPositions(
  db: TenantClient,
  rows: ReadonlyArray<{ id: string; position: number }>,
) {
  for (const row of rows) {
    await db.deal.updateMany({ where: { id: row.id }, data: { position: row.position } });
  }
}

export function createDeal(
  db: TenantClient,
  data: Omit<Prisma.DealUncheckedCreateInput, 'brokerageId'>,
) {
  return db.deal.create({
    data: data as Prisma.DealUncheckedCreateInput,
    select: { id: true },
  });
}

export function updateDeal(db: TenantClient, id: string, data: Prisma.DealUncheckedUpdateInput) {
  return db.deal.updateMany({ where: { id }, data });
}

export function deleteDeal(db: TenantClient, id: string) {
  return db.deal.deleteMany({ where: { id } });
}

/** Negociações da etapa, na ordem da coluna (para anexar ao destino na exclusão da etapa). */
export function stageDeals(db: TenantClient, stageId: string) {
  return db.deal.findMany({
    where: { stageId },
    select: { id: true },
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
  });
}

export function deleteAiSummary(db: TenantClient, dealId: string) {
  return db.aiSummary.deleteMany({ where: { entityType: 'DEAL', entityId: dealId } });
}

export function findAiSummary(db: TenantClient, dealId: string) {
  return db.aiSummary.findFirst({
    where: { entityType: 'DEAL', entityId: dealId },
    select: { status: true, content: true, error: true, requestedAt: true, generatedAt: true },
  });
}

// ---------- Atividades ----------

export const activitySelect = {
  id: true,
  dealId: true,
  type: true,
  content: true,
  dueAt: true,
  completedAt: true,
  userId: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.DealActivitySelect;

export type ActivityRow = Prisma.DealActivityGetPayload<{ select: typeof activitySelect }>;

export async function listActivities(
  db: TenantClient,
  dealId: string,
  page: { skip: number; take: number },
) {
  // Sequencial: também é chamada dentro de transações (uma conexão só).
  const where = { dealId };
  const rows = await db.dealActivity.findMany({
    where,
    select: activitySelect,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    ...page,
  });
  return [rows, await db.dealActivity.count({ where })] as const;
}

/** Atividade cuja negociação está no escopo de quem consulta. */
export function findActivity(db: TenantClient, id: string, dealScope: Prisma.DealWhereInput) {
  return db.dealActivity.findFirst({
    where: { id, deal: dealScope },
    select: activitySelect,
  });
}

export function createActivity(
  db: TenantClient,
  data: Omit<Prisma.DealActivityUncheckedCreateInput, 'brokerageId'>,
) {
  return db.dealActivity.create({
    data: data as Prisma.DealActivityUncheckedCreateInput,
    select: activitySelect,
  });
}

export function updateActivity(
  db: TenantClient,
  id: string,
  data: Prisma.DealActivityUncheckedUpdateInput,
) {
  return db.dealActivity.update({ where: { id }, data, select: activitySelect });
}
