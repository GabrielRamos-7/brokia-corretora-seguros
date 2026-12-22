// CRM (PRD, seção 8.13): etapas do funil (um por corretora, D-86), negociações com escopo de
// carteira, quadro Kanban, mover com posições em lacunas de 1024 e atividades. O status da
// negociação é o `kind` da etapa (D-91). Sem Fastify.
import {
  MAX_PIPELINE_STAGES,
  type ActivityCreateBody,
  type ActivityResponse,
  type ActivityUpdateBody,
  type BoardQuery,
  type BoardResponse,
  type DealCard,
  type DealCreateBody,
  type DealListItem,
  type DealMoveBody,
  type DealResponse,
  type DealsFilter,
  type DealUpdateBody,
  type PipelineResponse,
  type StageColor,
  type StageCreateBody,
  type StageResponse,
  type StageUpdateBody,
} from '@brokia/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import { buildPortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { formatDateOnly, parseDateOnly } from '../../shared/date/date.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import { isUniqueViolation } from '../../shared/db/prisma-errors.js';
import { getTenantPrisma, type TenantClient } from '../../shared/db/tenant-prisma.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/domain-errors.js';
import {
  buildPage,
  toSkipTake,
  type Page,
  type PaginationQuery,
  type Sort,
} from '../../shared/http/pagination.js';
import { toApi } from '../../shared/money/money.js';
import { findClientRef } from '../clients/clients.repository.js';
import { dealScopeWhere, findInsurerRef, findLineRef } from '../proposals/proposals.repository.js';
import { resolveParties } from '../proposals/proposals.service.js';
import { findMember, findPartnerByUser, findUserNames } from '../renewals/renewals.repository.js';
import * as repo from './crm.repository.js';
import { endPosition, positionBetween, renumbered } from './deal-position.js';

const STAGE_NOT_FOUND = 'Stage not found.';
const DEAL_NOT_FOUND = 'Deal not found.';
const ACTIVITY_NOT_FOUND = 'Activity not found.';
const STAGE_NAME_TAKEN = 'A stage with this name already exists.';
const RECENT_ACTIVITIES = 5;

type DealSortable = 'createdAt' | 'updatedAt' | 'expectedCloseDate' | 'expectedPremium' | 'title';

function scopeWhere(ctx: RequestContext): Prisma.DealWhereInput {
  return dealScopeWhere(buildPortfolioScope(ctx), ctx.userId);
}

// ---------- Serialização ----------

async function userNames(ids: ReadonlyArray<string | null>): Promise<Map<string, string>> {
  const rows = await findUserNames(
    basePrisma,
    ids.filter((id): id is string => !!id),
  );
  return new Map(rows.map((user) => [user.id, user.name]));
}

function userRef(names: Map<string, string>, id: string | null) {
  return id ? { id, name: names.get(id) ?? 'Usuário removido' } : null;
}

function toStage(row: repo.StageRow, dealsCount: number): StageResponse {
  return {
    id: row.id,
    name: row.name,
    color: row.color as StageColor,
    kind: row.kind,
    position: row.position,
    dealsCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toCard(row: repo.DealCardRow, names: Map<string, string>): DealCard {
  return {
    id: row.id,
    title: row.title,
    stageId: row.stageId,
    position: row.position,
    status: row.stage.kind,
    client: row.client,
    leadName: row.leadName,
    line: row.line,
    insurer: row.insurer,
    expectedPremium: row.expectedPremium ? toApi(row.expectedPremium) : null,
    expectedCloseDate: row.expectedCloseDate ? formatDateOnly(row.expectedCloseDate) : null,
    owner: userRef(names, row.ownerUserId),
    agent: row.agent,
    producer: row.producer,
    openTasksCount: row._count.activities,
    hasProposal: !!row.proposal,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toListItem(row: repo.DealCardRow, names: Map<string, string>): DealListItem {
  return {
    ...toCard(row, names),
    stage: { ...row.stage, color: row.stage.color as StageColor },
    wonAt: row.wonAt?.toISOString() ?? null,
    lostAt: row.lostAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Autor ou papel com escopo `all` (owner, admin, manager, staff) edita a atividade. */
function canEditActivity(ctx: RequestContext, row: repo.ActivityRow): boolean {
  return row.userId === ctx.userId || buildPortfolioScope(ctx).kind === 'all';
}

function toActivity(
  ctx: RequestContext,
  row: repo.ActivityRow,
  names: Map<string, string>,
): ActivityResponse {
  return {
    id: row.id,
    dealId: row.dealId,
    type: row.type,
    content: row.content,
    dueAt: row.dueAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    user: userRef(names, row.userId),
    canEdit: canEditActivity(ctx, row),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function toDetail(
  db: TenantClient,
  ctx: RequestContext,
  row: repo.DealDetailRow,
): Promise<DealResponse> {
  // Sequencial: `db` pode ser a transação (uma conexão só, sem consultas em paralelo).
  const [activities] = await repo.listActivities(db, row.id, { skip: 0, take: RECENT_ACTIVITIES });
  const summary = await repo.findAiSummary(db, row.id);
  const names = await userNames([row.ownerUserId, ...activities.map((a) => a.userId)]);
  return {
    ...toListItem(row, names),
    leadEmail: row.leadEmail,
    leadPhone: row.leadPhone,
    lostReason: row.lostReason,
    notes: row.notes,
    proposal: row.proposal,
    recentActivities: activities.map((activity) => toActivity(ctx, activity, names)),
    aiSummary: summary
      ? {
          status: summary.status,
          content: summary.content,
          error: summary.error,
          requestedAt: summary.requestedAt?.toISOString() ?? null,
          generatedAt: summary.generatedAt?.toISOString() ?? null,
        }
      : null,
    createdById: row.createdById,
  };
}

function dealSnapshot(row: repo.DealDetailRow): Record<string, unknown> {
  return {
    title: row.title,
    stageId: row.stageId,
    status: row.stage.kind,
    clientId: row.clientId,
    leadName: row.leadName,
    leadEmail: row.leadEmail,
    leadPhone: row.leadPhone,
    lineId: row.lineId,
    insurerId: row.insurerId,
    expectedPremium: row.expectedPremium ? toApi(row.expectedPremium) : null,
    expectedCloseDate: row.expectedCloseDate ? formatDateOnly(row.expectedCloseDate) : null,
    ownerUserId: row.ownerUserId,
    agentId: row.agentId,
    producerId: row.producerId,
    lostReason: row.lostReason,
    notes: row.notes,
  };
}

function stageSnapshot(row: repo.StageRow): Record<string, unknown> {
  return { name: row.name, color: row.color, kind: row.kind, position: row.position };
}

// ---------- Funil e etapas ----------

async function pipelineStages(db: TenantClient, ctx: RequestContext): Promise<StageResponse[]> {
  // Sequencial: também roda dentro da transação da reordenação.
  const stages = await repo.listStages(db);
  const counts = await repo.countDealsByStage(db, scopeWhere(ctx));
  return stages.map((stage) => toStage(stage, counts.get(stage.id)?.count ?? 0));
}

export async function getPipeline(ctx: RequestContext): Promise<PipelineResponse> {
  assertCan(ctx, 'pipeline', 'read');
  return { stages: await pipelineStages(getTenantPrisma(ctx), ctx) };
}

async function loadStage(db: TenantClient, id: string) {
  const stage = await repo.findStage(db, id);
  if (!stage) throw new NotFoundError(STAGE_NOT_FOUND);
  return stage;
}

async function assertStageNameFree(db: TenantClient, name: string, exceptId?: string) {
  if (await repo.findStageByName(db, name, exceptId)) throw new ConflictError(STAGE_NAME_TAKEN);
}

/** Etapa nova é sempre OPEN e entra logo depois da última etapa aberta. */
export async function createStage(
  ctx: RequestContext,
  input: StageCreateBody,
): Promise<StageResponse> {
  assertCan(ctx, 'pipeline', 'create');
  try {
    return await getTenantPrisma(ctx).$transaction(async (tx) => {
      await repo.lock(tx, ctx.brokerageId, 'pipeline');
      const stages = await repo.listStages(tx);
      if (stages.length >= MAX_PIPELINE_STAGES) {
        throw new ValidationError(`The pipeline can have at most ${MAX_PIPELINE_STAGES} stages.`);
      }
      await assertStageNameFree(tx, input.name);

      const created = await repo.createStage(tx, {
        name: input.name,
        color: input.color,
        position: stages.length,
      });
      const lastOpen = stages.findLastIndex((stage) => stage.kind === 'OPEN');
      const order = stages.map((stage) => stage.id);
      order.splice(lastOpen + 1, 0, created.id);
      await repo.setStagePositions(tx, order);

      const row = await loadStage(tx, created.id);
      await audit.record(tx, ctx, {
        action: 'pipeline-stage.create',
        entityType: 'pipeline_stage',
        entityId: row.id,
        after: stageSnapshot(row),
      });
      return toStage(row, 0);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError(STAGE_NAME_TAKEN);
    throw error;
  }
}

/** Nome e cor; o tipo (OPEN, WON, LOST) não muda. */
export async function updateStage(
  ctx: RequestContext,
  id: string,
  input: StageUpdateBody,
): Promise<StageResponse> {
  assertCan(ctx, 'pipeline', 'update');
  try {
    return await getTenantPrisma(ctx).$transaction(async (tx) => {
      const before = await loadStage(tx, id);
      if (input.name !== undefined) await assertStageNameFree(tx, input.name, id);
      const after = await repo.updateStage(tx, id, { name: input.name, color: input.color });
      await audit.record(tx, ctx, {
        action: 'pipeline-stage.update',
        entityType: 'pipeline_stage',
        entityId: id,
        before: stageSnapshot(before),
        after: stageSnapshot(after),
      });
      const counts = await repo.countDealsByStage(tx, { AND: [scopeWhere(ctx), { stageId: id }] });
      return toStage(after, counts.get(id)?.count ?? 0);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError(STAGE_NAME_TAKEN);
    throw error;
  }
}

/** Lista com TODAS as etapas na nova ordem; grava `position` 0..n−1. */
export async function reorderStages(
  ctx: RequestContext,
  stageIds: readonly string[],
): Promise<StageResponse[]> {
  assertCan(ctx, 'pipeline', 'reorder');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    await repo.lock(tx, ctx.brokerageId, 'pipeline');
    const stages = await repo.listStages(tx);
    const known = new Set(stages.map((stage) => stage.id));
    if (stageIds.length !== stages.length || !stageIds.every((id) => known.has(id))) {
      throw new ValidationError('Provide all the stages of the pipeline, in the new order.');
    }
    await repo.setStagePositions(tx, stageIds);
    await audit.record(tx, ctx, {
      action: 'pipeline-stage.reorder',
      entityType: 'pipeline',
      entityId: ctx.brokerageId,
      before: { stageIds: stages.map((stage) => stage.id) },
      after: { stageIds: [...stageIds] },
    });
    return pipelineStages(tx, ctx);
  });
}

/**
 * Exclusão de etapa aberta. Com negociações, `targetStageId` (outra etapa aberta) é obrigatório:
 * as negociações vão para o fim do destino, na mesma ordem, e a etapa é excluída na mesma
 * transação. Etapas WON/LOST e a última aberta não podem ser excluídas.
 */
export async function deleteStage(
  ctx: RequestContext,
  id: string,
  targetStageId: string | undefined,
): Promise<void> {
  assertCan(ctx, 'pipeline', 'delete');
  await getTenantPrisma(ctx).$transaction(async (tx) => {
    await repo.lock(tx, ctx.brokerageId, 'pipeline');
    const stages = await repo.listStages(tx);
    const stage = stages.find((row) => row.id === id);
    if (!stage) throw new NotFoundError(STAGE_NOT_FOUND);
    if (stage.kind !== 'OPEN') {
      throw new ValidationError('The won and lost stages cannot be deleted.');
    }
    if (stages.filter((row) => row.kind === 'OPEN').length <= 1) {
      throw new ValidationError('The pipeline needs at least one open stage.');
    }

    // Trava as duas colunas (em ordem fixa): nenhum card entra ou sai enquanto a etapa é excluída.
    const target = targetStageId ? stages.find((row) => row.id === targetStageId) : undefined;
    for (const key of [id, target?.id].filter((v): v is string => !!v).sort()) {
      await repo.lock(tx, ctx.brokerageId, `column:${key}`);
    }

    const deals = await repo.stageDeals(tx, id);
    let moved = 0;
    if (deals.length > 0) {
      if (!targetStageId) {
        throw new ConflictError(
          'The stage has deals; choose the open stage that will receive them.',
          { dealsCount: deals.length },
        );
      }
      if (!target || target.id === id || target.kind !== 'OPEN') {
        throw new ValidationError('Choose another open stage to receive the deals.');
      }
      let position = endPosition(await repo.lastPosition(tx, target.id));
      for (const deal of deals) {
        await repo.updateDeal(tx, deal.id, { stageId: target.id, position });
        position = endPosition(position);
      }
      moved = deals.length;
    }

    await repo.deleteStage(tx, id);
    await repo.setStagePositions(
      tx,
      stages.filter((row) => row.id !== id).map((row) => row.id),
    );
    await audit.record(tx, ctx, {
      action: 'pipeline-stage.delete',
      entityType: 'pipeline_stage',
      entityId: id,
      before: { ...stageSnapshot(stage), dealsCount: deals.length },
      after: moved ? { movedDeals: moved, targetStageId: target!.id } : undefined,
    });
  });
}

// ---------- Negociações: consultas ----------

async function loadDeal(db: TenantClient, ctx: RequestContext, id: string) {
  // Fora do escopo de carteira: tratada como inexistente (404).
  const row = await repo.findDeal(db, id, scopeWhere(ctx));
  if (!row) throw new NotFoundError(DEAL_NOT_FOUND);
  return row;
}

export async function listDeals(
  ctx: RequestContext,
  query: PaginationQuery & DealsFilter & { sort: Sort<DealSortable> },
): Promise<Page<DealListItem>> {
  assertCan(ctx, 'deal', 'read');
  const where: Prisma.DealWhereInput = {
    AND: [
      scopeWhere(ctx),
      repo.dealFilterWhere({
        q: query.q,
        stageId: query.stageId,
        status: query.status,
        clientId: query.clientId,
        producerId: query.producerId,
        ownerUserId: query.ownerUserId,
        expectedCloseFrom: query.expectedCloseFrom
          ? parseDateOnly(query.expectedCloseFrom)
          : undefined,
        expectedCloseTo: query.expectedCloseTo ? parseDateOnly(query.expectedCloseTo) : undefined,
      }),
    ],
  };
  const [rows, total] = await repo.listDeals(
    getTenantPrisma(ctx),
    where,
    query.sort,
    toSkipTake(query),
  );
  const names = await userNames(rows.map((row) => row.ownerUserId));
  return buildPage(
    rows.map((row) => toListItem(row, names)),
    total,
    query,
  );
}

/** Quadro: colunas na ordem do funil, com os primeiros cards, total e soma do prêmio previsto. */
export async function getBoard(ctx: RequestContext, query: BoardQuery): Promise<BoardResponse> {
  assertCan(ctx, 'deal', 'read');
  const db = getTenantPrisma(ctx);
  const where: Prisma.DealWhereInput = {
    AND: [
      scopeWhere(ctx),
      repo.dealFilterWhere({
        q: query.q,
        producerId: query.producerId,
        ownerUserId: query.ownerUserId,
      }),
    ],
  };
  const [stages, totals] = await Promise.all([
    repo.listStages(db),
    repo.countDealsByStage(db, where),
  ]);
  const columns = await Promise.all(
    stages.map((stage) => repo.listColumnCards(db, where, stage.id, query.limitPerStage)),
  );
  const names = await userNames(columns.flat().map((row) => row.ownerUserId));
  // `dealsCount` da etapa segue o escopo (não os filtros do quadro), como em `/crm/pipeline`.
  const scoped = await repo.countDealsByStage(db, scopeWhere(ctx));
  return {
    stages: stages.map((stage, index) => {
      const total = totals.get(stage.id);
      return {
        stage: toStage(stage, scoped.get(stage.id)?.count ?? 0),
        deals: columns[index]!.map((row) => toCard(row, names)),
        total: total?.count ?? 0,
        totalExpectedPremium: toApi(total?.expectedPremium ?? 0),
      };
    }),
  };
}

export async function getDeal(ctx: RequestContext, id: string): Promise<DealResponse> {
  assertCan(ctx, 'deal', 'read');
  const db = getTenantPrisma(ctx);
  return toDetail(db, ctx, await loadDeal(db, ctx, id));
}

// ---------- Negociações: criação e edição ----------

async function loadActiveClient(db: TenantClient, ctx: RequestContext, id: string) {
  const client = await findClientRef(db, id, buildPortfolioScope(ctx));
  if (!client) throw new NotFoundError('Client not found.');
  if (client.status !== 'ACTIVE') throw new ValidationError('The client is inactive.');
  return client;
}

async function assertActiveLine(db: TenantClient, id: string) {
  const line = await findLineRef(db, id);
  if (!line || line.status !== 'ACTIVE') throw new ValidationError('Invalid or inactive line.');
}

async function assertActiveInsurer(db: TenantClient, id: string) {
  const insurer = await findInsurerRef(db, id);
  if (!insurer || insurer.status !== 'ACTIVE') {
    throw new ValidationError('Invalid or inactive insurer.');
  }
}

/**
 * Papel do responsável na corretora, lido ANTES da transação: `Member` não tem tenant e é lido pelo
 * cliente base, que usaria uma segunda conexão do pool dentro da transação (com moves em fila na
 * trava da coluna, o pool esgota e a transação expira). `null` = sem responsável ou o próprio
 * usuário (sempre aceito).
 */
async function ownerRole(ctx: RequestContext, ownerUserId: string | null | undefined) {
  if (!ownerUserId || ownerUserId === ctx.userId) return null;
  const member = await findMember(basePrisma, ctx.brokerageId, ownerUserId);
  if (!member) throw new ValidationError('The owner must be a member of this brokerage.');
  return member.role;
}

/**
 * O responsável precisa enxergar a negociação: um agente só pela própria carteira (agente ou
 * produtor dele); um produtor passa a enxergá-la por ser o responsável.
 */
async function assertOwner(
  db: TenantClient,
  ownerUserId: string | null,
  role: string | null,
  parties: { agentId: string | null; producerParentId: string | null },
) {
  if (!ownerUserId || !role) return;
  if (role === 'agent') {
    const partner = await findPartnerByUser(db, ownerUserId);
    const agentId = partner?.kind === 'AGENT' ? partner.id : null;
    if (!agentId || (parties.agentId !== agentId && parties.producerParentId !== agentId)) {
      throw new ValidationError('The owner cannot access this deal.');
    }
  }
}

/** Campos de status ao entrar em uma etapa (D-91). `previous` = tipo da etapa de origem. */
function statusFields(
  target: 'OPEN' | 'WON' | 'LOST',
  previous: 'OPEN' | 'WON' | 'LOST' | null,
  lostReason: string | null | undefined,
  now: Date,
): Prisma.DealUncheckedUpdateInput {
  if (target === 'OPEN') return { wonAt: null, lostAt: null, lostReason: null };
  if (target === 'WON') {
    return previous === 'WON' ? {} : { wonAt: now, lostAt: null, lostReason: null };
  }
  const reason = lostReason === undefined ? {} : { lostReason };
  return previous === 'LOST'
    ? reason
    : { lostAt: now, wonAt: null, lostReason: lostReason ?? null };
}

export async function createDeal(
  ctx: RequestContext,
  input: DealCreateBody,
): Promise<DealResponse> {
  assertCan(ctx, 'deal', 'create');
  const ownerUserId = input.ownerUserId === undefined ? ctx.userId : input.ownerUserId;
  const role = await ownerRole(ctx, ownerUserId);
  const db = getTenantPrisma(ctx);
  const dealId = await db.$transaction(async (tx) => {
    const client = input.clientId ? await loadActiveClient(tx, ctx, input.clientId) : null;
    if (input.lineId) await assertActiveLine(tx, input.lineId);
    if (input.insurerId) await assertActiveInsurer(tx, input.insurerId);
    const { producer, agent } = await resolveParties(
      tx,
      ctx,
      { producerId: input.producerId, agentId: input.agentId },
      client?.producerId ?? null,
    );

    const stages = await repo.listStages(tx);
    const stage = input.stageId
      ? stages.find((row) => row.id === input.stageId)
      : stages.find((row) => row.kind === 'OPEN');
    if (!stage) throw new ValidationError('Invalid stage.');

    await assertOwner(tx, ownerUserId, role, {
      agentId: agent?.id ?? null,
      producerParentId: producer?.parentId ?? null,
    });

    await repo.lock(tx, ctx.brokerageId, `column:${stage.id}`);
    const position = endPosition(await repo.lastPosition(tx, stage.id));
    const now = new Date();
    const created = await repo.createDeal(tx, {
      stageId: stage.id,
      position,
      title: input.title,
      clientId: client?.id ?? null,
      leadName: input.leadName ?? null,
      leadEmail: input.leadEmail ?? null,
      leadPhone: input.leadPhone ?? null,
      lineId: input.lineId ?? null,
      insurerId: input.insurerId ?? null,
      expectedPremium: input.expectedPremium ?? null,
      expectedCloseDate: input.expectedCloseDate ? parseDateOnly(input.expectedCloseDate) : null,
      ownerUserId,
      agentId: agent?.id ?? null,
      producerId: producer?.id ?? null,
      notes: input.notes ?? null,
      createdById: ctx.userId,
      // Status pela etapa (D-91): criar direto em WON ou LOST já grava a data.
      wonAt: stage.kind === 'WON' ? now : null,
      lostAt: stage.kind === 'LOST' ? now : null,
    });

    // Quem cria sempre enxerga a negociação: o produtor é forçado e o agente fica na carteira.
    const row = (await repo.findDeal(tx, created.id, {}))!;
    await audit.record(tx, ctx, {
      action: 'deal.create',
      entityType: 'deal',
      entityId: row.id,
      after: dealSnapshot(row),
    });
    return row.id;
  });
  return getDealDetail(db, ctx, dealId);
}

/**
 * Resposta montada DEPOIS do commit: os nomes de usuário vêm do cliente base (outra conexão), que
 * não deve ser usado dentro da transação (ver `ownerRole`).
 */
async function getDealDetail(db: TenantClient, ctx: RequestContext, id: string) {
  return toDetail(db, ctx, (await repo.findDeal(db, id, {}))!);
}

export async function updateDeal(
  ctx: RequestContext,
  id: string,
  input: DealUpdateBody,
): Promise<DealResponse> {
  assertCan(ctx, 'deal', 'update');
  const role = await ownerRole(ctx, input.ownerUserId);
  const db = getTenantPrisma(ctx);
  await db.$transaction(async (tx) => {
    const before = await loadDeal(tx, ctx, id);

    const clientChanged = input.clientId !== undefined && input.clientId !== before.clientId;
    if (clientChanged && before.proposal) {
      throw new ConflictError('The deal has a proposal; its client cannot be changed.');
    }
    const client =
      clientChanged && input.clientId ? await loadActiveClient(tx, ctx, input.clientId) : null;
    const clientId = input.clientId === undefined ? before.clientId : input.clientId;
    const leadName = input.leadName === undefined ? before.leadName : input.leadName;
    if (!clientId && !leadName) throw new ValidationError('Provide the client or the lead name.');

    if (input.lineId && input.lineId !== before.lineId) await assertActiveLine(tx, input.lineId);
    if (input.insurerId && input.insurerId !== before.insurerId) {
      await assertActiveInsurer(tx, input.insurerId);
    }

    let agentId = before.agentId;
    let producerId = before.producerId;
    let producerParentId: string | null = null;
    if (input.producerId !== undefined || input.agentId !== undefined) {
      const parties = await resolveParties(
        tx,
        ctx,
        { producerId: input.producerId, agentId: input.agentId },
        client?.producerId ?? null,
        { producerId: before.producerId, agentId: before.agentId },
      );
      agentId = parties.agent?.id ?? null;
      producerId = parties.producer?.id ?? null;
      producerParentId = parties.producer?.parentId ?? null;
    }

    const ownerUserId = input.ownerUserId === undefined ? before.ownerUserId : input.ownerUserId;
    if (ownerUserId !== before.ownerUserId) {
      await assertOwner(tx, ownerUserId, role, { agentId, producerParentId });
    }

    await repo.updateDeal(tx, id, {
      title: input.title,
      clientId,
      leadName,
      leadEmail: input.leadEmail,
      leadPhone: input.leadPhone,
      lineId: input.lineId,
      insurerId: input.insurerId,
      expectedPremium: input.expectedPremium,
      expectedCloseDate:
        input.expectedCloseDate === undefined
          ? undefined
          : input.expectedCloseDate
            ? parseDateOnly(input.expectedCloseDate)
            : null,
      ownerUserId,
      agentId,
      producerId,
      notes: input.notes,
    });

    const after = (await repo.findDeal(tx, id, {}))!;
    await audit.record(tx, ctx, {
      action: 'deal.update',
      entityType: 'deal',
      entityId: id,
      before: dealSnapshot(before),
      after: dealSnapshot(after),
    });
  });
  return getDealDetail(db, ctx, id);
}

/** Exclusão física com auditoria; negociação com proposta vinculada → 409. */
export async function deleteDeal(ctx: RequestContext, id: string): Promise<void> {
  assertCan(ctx, 'deal', 'delete');
  await getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await loadDeal(tx, ctx, id);
    if (before.proposal) {
      throw new ConflictError('The deal has a proposal and cannot be deleted.');
    }
    await repo.deleteAiSummary(tx, id);
    await repo.deleteDeal(tx, id);
    await audit.record(tx, ctx, {
      action: 'deal.delete',
      entityType: 'deal',
      entityId: id,
      before: dealSnapshot(before),
    });
  });
}

// ---------- Mover ----------

/**
 * Move ou reordena (PRD, seção 8.13). `previousDealId` é o card logo acima na nova posição
 * (`null` = topo). Topo → `primeiro − 1024`; fim → `último + 1024`; entre dois → média inteira;
 * sem lacuna → a coluna é renumerada (`i × 1024`) na mesma transação. O status segue a etapa.
 */
export async function moveDeal(
  ctx: RequestContext,
  id: string,
  input: DealMoveBody,
): Promise<DealCard> {
  assertCan(ctx, 'deal', 'move');
  const db = getTenantPrisma(ctx);
  await db.$transaction(async (tx) => {
    const before = await loadDeal(tx, ctx, id);
    await repo.lock(tx, ctx.brokerageId, `column:${input.stageId}`);
    const target = await repo.findStage(tx, input.stageId);
    if (!target) throw new ValidationError('Invalid stage.');
    if (input.previousDealId === id) {
      throw new ValidationError('A deal cannot be placed after itself.');
    }

    // A coluna inteira (sem o próprio card), não só a parte visível: a posição é global.
    let column = await repo.columnPositions(tx, target.id, id);
    const index = input.previousDealId
      ? column.findIndex((row) => row.id === input.previousDealId)
      : -1;
    if (input.previousDealId && index < 0) {
      throw new ValidationError('The previous deal is not in the target stage.');
    }
    const neighbors = () => ({
      previous: index >= 0 ? column[index]!.position : null,
      next: column[index + 1]?.position ?? null,
    });

    let position = positionBetween(neighbors());
    let renumberedColumn = false;
    if (position === null) {
      const positions = renumbered(column.length);
      const changed = column
        .map((row, i) => ({ id: row.id, position: positions[i]! }))
        .filter((row, i) => row.position !== column[i]!.position);
      await repo.setDealPositions(tx, changed);
      column = column.map((row, i) => ({ id: row.id, position: positions[i]! }));
      position = positionBetween(neighbors())!;
      renumberedColumn = true;
    }

    const now = new Date();
    await repo.updateDeal(tx, id, {
      stageId: target.id,
      position,
      ...statusFields(target.kind, before.stage.kind, input.lostReason, now),
    });

    await audit.record(tx, ctx, {
      action: 'deal.move',
      entityType: 'deal',
      entityId: id,
      before: { stageId: before.stageId, status: before.stage.kind, position: before.position },
      after: {
        stageId: target.id,
        status: target.kind,
        position,
        ...(renumberedColumn ? { renumberedColumn: true } : {}),
        ...(target.kind === 'LOST' && input.lostReason ? { lostReason: input.lostReason } : {}),
      },
    });
  });
  // Card definitivo (stageId, position, status) lido depois do commit.
  const card = (await repo.findDealCard(db, id))!;
  return toCard(card, await userNames([card.ownerUserId]));
}

// ---------- Atividades ----------

export async function listActivities(
  ctx: RequestContext,
  dealId: string,
  query: PaginationQuery,
): Promise<Page<ActivityResponse>> {
  assertCan(ctx, 'deal', 'read');
  const db = getTenantPrisma(ctx);
  await loadDeal(db, ctx, dealId);
  const [rows, total] = await repo.listActivities(db, dealId, toSkipTake(query));
  const names = await userNames(rows.map((row) => row.userId));
  return buildPage(
    rows.map((row) => toActivity(ctx, row, names)),
    total,
    query,
  );
}

export async function createActivity(
  ctx: RequestContext,
  dealId: string,
  input: ActivityCreateBody,
): Promise<ActivityResponse> {
  assertCan(ctx, 'deal', 'update');
  const row = await getTenantPrisma(ctx).$transaction(async (tx) => {
    await loadDeal(tx, ctx, dealId);
    const row = await repo.createActivity(tx, {
      dealId,
      type: input.type,
      content: input.content,
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
      userId: ctx.userId,
    });
    await audit.record(tx, ctx, {
      action: 'deal-activity.create',
      entityType: 'deal_activity',
      entityId: row.id,
      after: { dealId, type: row.type, dueAt: row.dueAt?.toISOString() ?? null },
    });
    return row;
  });
  return toActivity(ctx, row, await userNames([row.userId]));
}

/** Só o autor e papéis com escopo `all` editam; `completed` conclui ou reabre. */
export async function updateActivity(
  ctx: RequestContext,
  id: string,
  input: ActivityUpdateBody,
): Promise<ActivityResponse> {
  assertCan(ctx, 'deal', 'update');
  const after = await getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await repo.findActivity(tx, id, scopeWhere(ctx));
    if (!before) throw new NotFoundError(ACTIVITY_NOT_FOUND);
    if (!canEditActivity(ctx, before)) {
      throw new ForbiddenError('Only the author can edit this activity.');
    }
    const completedAt =
      input.completed === undefined
        ? undefined
        : input.completed
          ? (before.completedAt ?? new Date())
          : null;
    const after = await repo.updateActivity(tx, id, {
      content: input.content,
      dueAt: input.dueAt === undefined ? undefined : input.dueAt ? new Date(input.dueAt) : null,
      completedAt,
    });
    await audit.record(tx, ctx, activityAudit(before, after));
    return after;
  });
  return toActivity(ctx, after, await userNames([after.userId]));
}

function activityAudit(before: repo.ActivityRow, after: repo.ActivityRow) {
  const completed = !before.completedAt && !!after.completedAt;
  const snapshot = (row: repo.ActivityRow) => ({
    dueAt: row.dueAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    contentLength: row.content.length,
  });
  return {
    action: completed ? 'deal-activity.complete' : 'deal-activity.update',
    entityType: 'deal_activity',
    entityId: after.id,
    before: snapshot(before),
    after: snapshot(after),
  };
}
