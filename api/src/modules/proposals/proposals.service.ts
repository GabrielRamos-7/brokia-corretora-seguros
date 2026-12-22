// Propostas (PRD, seção 8.7): criação, cálculo, itens e coberturas, máquina de estados, duplicação
// e soft delete. Sem Fastify.
import {
  PROPOSAL_TRANSITIONS,
  type CoverageSelection,
  type ProposalCalculateBody,
  type ProposalCalculateResponse,
  type ProposalCoverageInput,
  type ProposalCreateBody,
  type ProposalItemCreateBody,
  type ProposalItemResponse,
  type ProposalItemUpdateBody,
  type ProposalListItem,
  type ProposalResponse,
  type ProposalsFilter,
  type ProposalStatus,
  type ProposalStatusBody,
  type ProposalUpdateBody,
} from '@brokia/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import { buildPortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import {
  addMonths,
  formatDateOnly,
  parseDateOnly,
  todayInSaoPaulo,
} from '../../shared/date/date.js';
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
import { D, toApi, type DecimalValue } from '../../shared/money/money.js';
import { nextSequenceNumber } from '../../shared/sequences/sequences.js';
import { findClientRef } from '../clients/clients.repository.js';
import { calculatePricing, planInstallments } from './pricing.js';
import * as repo from './proposals.repository.js';

const NOT_FOUND = 'Proposal not found.';
const NOT_DRAFT = 'Only draft proposals can be edited.';
const RACE = 'The proposal was changed by another request; reload it and try again.';
const MAX_TERM_MONTHS = 60;

type Sortable = 'createdAt' | 'number' | 'startDate' | 'totalPremium';

// ---------- Serialização ----------

const isoDate = (value: Date | null) => (value ? formatDateOnly(value) : null);

function toListItem(row: repo.ProposalListRow): ProposalListItem {
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    client: row.client,
    insurer: row.insurer,
    line: row.line,
    agent: row.agent,
    producer: row.producer,
    insurerProposalNumber: row.insurerProposalNumber,
    startDate: formatDateOnly(row.startDate),
    endDate: formatDateOnly(row.endDate),
    validUntil: isoDate(row.validUntil),
    netPremium: toApi(row.netPremium),
    totalPremium: toApi(row.totalPremium),
    installmentsCount: row.installmentsCount,
    itemsCount: row._count.items,
    policyId: row.policy?.id ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toItemResponse(row: repo.ProposalItemRow): ProposalItemResponse {
  return {
    id: row.id,
    coveredItem: {
      id: row.coveredItem.id,
      type: row.coveredItem.type,
      description: row.coveredItem.description,
      identifier: row.coveredItem.identifier,
      status: row.coveredItem.status,
    },
    coverages: row.coverages as CoverageSelection[],
    notes: row.notes,
  };
}

async function toResponse(
  db: TenantClient,
  row: repo.ProposalDetailRow,
): Promise<ProposalResponse> {
  const summary = await repo.findAiSummary(db, row.id);
  return {
    ...toListItem(row),
    dealId: row.dealId,
    renewalId: row.renewalId,
    policyFee: toApi(row.policyFee),
    iofAmount: toApi(row.iofAmount),
    firstDueDate: formatDateOnly(row.firstDueDate),
    paymentMethod: row.paymentMethod,
    commissionRatePercent: toApi(row.commissionRatePercent),
    agentSharePercent: toApi(row.agentSharePercent),
    producerSharePercent: toApi(row.producerSharePercent),
    sentAt: row.sentAt?.toISOString() ?? null,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    rejectionReason: row.rejectionReason,
    cancellationReason: row.cancellationReason,
    notes: row.notes,
    createdById: row.createdById,
    items: row.items.map(toItemResponse),
    aiSummary: summary
      ? {
          status: summary.status,
          content: summary.content,
          error: summary.error,
          requestedAt: summary.requestedAt?.toISOString() ?? null,
          generatedAt: summary.generatedAt?.toISOString() ?? null,
        }
      : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Snapshot auditável (sem contadores e relações de exibição). */
function snapshot(row: repo.ProposalDetailRow): Record<string, unknown> {
  return {
    number: row.number,
    status: row.status,
    clientId: row.clientId,
    insurerId: row.insurerId,
    lineId: row.lineId,
    agentId: row.agentId,
    producerId: row.producerId,
    dealId: row.dealId,
    renewalId: row.renewalId,
    insurerProposalNumber: row.insurerProposalNumber,
    startDate: formatDateOnly(row.startDate),
    endDate: formatDateOnly(row.endDate),
    validUntil: isoDate(row.validUntil),
    netPremium: toApi(row.netPremium),
    policyFee: toApi(row.policyFee),
    iofAmount: toApi(row.iofAmount),
    totalPremium: toApi(row.totalPremium),
    installmentsCount: row.installmentsCount,
    firstDueDate: formatDateOnly(row.firstDueDate),
    paymentMethod: row.paymentMethod,
    commissionRatePercent: toApi(row.commissionRatePercent),
    agentSharePercent: toApi(row.agentSharePercent),
    producerSharePercent: toApi(row.producerSharePercent),
    notes: row.notes,
    items: row.items.map((item) => ({
      coveredItemId: item.coveredItemId,
      coverages: item.coverages,
      notes: item.notes,
    })),
  };
}

async function loadOrFail(db: TenantClient, ctx: RequestContext, id: string) {
  const row = await repo.findProposal(db, id, buildPortfolioScope(ctx));
  if (!row) throw new NotFoundError(NOT_FOUND);
  return row;
}

async function reload(db: TenantClient, id: string) {
  const row = await repo.findProposal(db, id, { kind: 'all' });
  if (!row) throw new NotFoundError(NOT_FOUND);
  return row;
}

// ---------- Regras de cadastro ----------

type PartnerRef = NonNullable<Awaited<ReturnType<typeof repo.findPartnerRef>>>;

async function loadPartner(
  db: TenantClient,
  id: string,
  kind: 'AGENT' | 'PRODUCER',
  allowInactive: boolean,
): Promise<PartnerRef> {
  const partner = await repo.findPartnerRef(db, id);
  if (!partner || partner.kind !== kind || (partner.status !== 'ACTIVE' && !allowInactive)) {
    throw new ValidationError(
      kind === 'PRODUCER' ? 'Invalid or inactive producer.' : 'Invalid or inactive agent.',
    );
  }
  return partner;
}

/**
 * Produtor e agente da proposta conforme o papel (PRD, seção 8.7.1):
 * - `producer`: sempre o próprio produtor;
 * - `agent`: o produtor (se houver) precisa ser dele, e o agente é ele mesmo;
 * - produtor com agente: o agente é o do produtor (outro valor enviado → 422);
 * - demais papéis: produtor e agente opcionais e ativos.
 * Sem `current` (criação), `producerId` ausente usa o produtor responsável pelo cliente.
 * Parceiro mantido como está não é revalidado (pode ter sido inativado depois).
 */
async function resolveParties(
  db: TenantClient,
  ctx: RequestContext,
  requested: { producerId?: string | null; agentId?: string | null },
  fallbackProducerId: string | null,
  current?: { producerId: string | null; agentId: string | null },
): Promise<{ producer: PartnerRef | null; agent: PartnerRef | null }> {
  let producerId: string | null;
  if (ctx.role === 'producer') {
    if (!ctx.producerId) throw new ForbiddenError('Your user is not linked to a producer record.');
    producerId = ctx.producerId;
  } else {
    if (ctx.role === 'agent' && !ctx.agentId) {
      throw new ForbiddenError('Your user is not linked to an agent record.');
    }
    producerId =
      requested.producerId !== undefined
        ? requested.producerId
        : current
          ? current.producerId
          : fallbackProducerId;
  }

  const producer = producerId
    ? await loadPartner(db, producerId, 'PRODUCER', producerId === current?.producerId)
    : null;
  if (ctx.role === 'agent' && producer && producer.parentId !== ctx.agentId) {
    throw new ValidationError('Choose one of your active producers.');
  }

  let agentId: string | null;
  if (producer?.parentId) {
    if (requested.agentId && requested.agentId !== producer.parentId) {
      throw new ValidationError("The agent must be the producer's agent.");
    }
    agentId = producer.parentId;
  } else if (ctx.role === 'agent') {
    if (requested.agentId && requested.agentId !== ctx.agentId) {
      throw new ValidationError('The agent of the proposal must be your own agent record.');
    }
    agentId = ctx.agentId;
  } else if (ctx.role === 'producer') {
    if (requested.agentId) throw new ValidationError('Your producer record has no agent.');
    agentId = null;
  } else {
    agentId =
      requested.agentId !== undefined ? requested.agentId : current ? current.agentId : null;
  }

  const agent = agentId
    ? await loadPartner(db, agentId, 'AGENT', agentId === current?.agentId)
    : null;
  return { producer, agent };
}

interface PercentContext {
  insurerDefault: DecimalValue | null;
  agent: PartnerRef | null;
  producer: PartnerRef | null;
  /** Valores atuais (edição) e o que mudou: parte trocada volta ao padrão se não vier valor. */
  current?: {
    commissionRatePercent: DecimalValue;
    agentSharePercent: DecimalValue;
    producerSharePercent: DecimalValue;
    insurerChanged: boolean;
    agentChanged: boolean;
    producerChanged: boolean;
  };
}

function resolvePercents(
  input: {
    commissionRatePercent?: string;
    agentSharePercent?: string;
    producerSharePercent?: string;
  },
  c: PercentContext,
) {
  const keep = <T>(changed: boolean | undefined, value: T | undefined) =>
    c.current && !changed ? value : undefined;

  const commission =
    input.commissionRatePercent ??
    keep(c.current?.insurerChanged, c.current?.commissionRatePercent) ??
    c.insurerDefault;
  if (commission === null || commission === undefined) {
    throw new ValidationError(
      'Provide the commission rate: the insurer has no default commission.',
    );
  }

  const share = (
    partner: PartnerRef | null,
    sent: string | undefined,
    currentValue: DecimalValue | undefined,
    changed: boolean | undefined,
    label: 'agent' | 'producer',
  ): DecimalValue => {
    if (!partner) {
      if (sent !== undefined && new D(sent).gt(0)) {
        throw new ValidationError(`The proposal has no ${label}: the ${label} share must be 0.`);
      }
      return 0;
    }
    return sent ?? keep(changed, currentValue) ?? partner.commissionSharePercent;
  };

  const agentShare = share(
    c.agent,
    input.agentSharePercent,
    c.current?.agentSharePercent,
    c.current?.agentChanged,
    'agent',
  );
  const producerShare = share(
    c.producer,
    input.producerSharePercent,
    c.current?.producerSharePercent,
    c.current?.producerChanged,
    'producer',
  );
  if (new D(agentShare).plus(producerShare).gt(100)) {
    throw new ValidationError('The agent and producer shares add up to more than 100%.');
  }
  return {
    commissionRatePercent: toApi(commission),
    agentSharePercent: toApi(agentShare),
    producerSharePercent: toApi(producerShare),
  };
}

/** Vigência: fim depois do início, no máximo 5 anos; validade (se enviada) a partir de hoje. */
function assertDates(startDate: string, endDate: string, validUntil?: string | null) {
  if (endDate <= startDate) {
    throw new ValidationError('The end date must be after the start date.');
  }
  if (endDate > addMonths(startDate, MAX_TERM_MONTHS)) {
    throw new ValidationError('The term cannot exceed 5 years.');
  }
  if (validUntil && validUntil < todayInSaoPaulo()) {
    throw new ValidationError('The validity date cannot be in the past.');
  }
}

async function loadInsurer(db: TenantClient, id: string, allowInactive = false) {
  const insurer = await repo.findInsurerRef(db, id);
  if (!insurer || (insurer.status !== 'ACTIVE' && !allowInactive)) {
    throw new ValidationError('Invalid or inactive insurer.');
  }
  return insurer;
}

async function loadLine(db: TenantClient, id: string, allowInactive = false) {
  const line = await repo.findLineRef(db, id);
  if (!line || (line.status !== 'ACTIVE' && !allowInactive)) {
    throw new ValidationError('Invalid or inactive line.');
  }
  return line;
}

async function loadClient(db: TenantClient, ctx: RequestContext, id: string) {
  // Cliente fora do tenant ou do escopo de carteira: tratado como inexistente.
  const client = await findClientRef(db, id, buildPortfolioScope(ctx));
  if (!client) throw new NotFoundError('Client not found.');
  if (client.status !== 'ACTIVE') throw new ValidationError('The client is inactive.');
  return client;
}

// ---------- Itens e coberturas ----------

type Catalog = Awaited<ReturnType<typeof repo.findLineCoverages>>;

function assertBasicIncluded(catalog: Catalog, coverageIds: ReadonlySet<string>) {
  const basic = catalog.find((coverage) => coverage.isBasic && coverage.status === 'ACTIVE');
  if (basic && !coverageIds.has(basic.id)) {
    throw new ValidationError(`Include the basic coverage "${basic.name}" of the line.`, {
      coverageId: basic.id,
    });
  }
}

/** Monta o snapshot das coberturas (D-87): código, nome e básica vêm do catálogo do ramo. */
function buildCoverages(catalog: Catalog, inputs: ProposalCoverageInput[]): CoverageSelection[] {
  const byId = new Map(catalog.map((coverage) => [coverage.id, coverage]));
  const selections = inputs.map((input): CoverageSelection => {
    const coverage = byId.get(input.coverageId);
    if (!coverage || coverage.status !== 'ACTIVE') {
      throw new ValidationError(
        'The coverage does not belong to the proposal line or is inactive.',
        {
          coverageId: input.coverageId,
        },
      );
    }
    return {
      coverageId: coverage.id,
      code: coverage.code,
      name: coverage.name,
      isBasic: coverage.isBasic,
      insuredAmount: toApi(input.insuredAmount),
      deductibleAmount: input.deductibleAmount != null ? toApi(input.deductibleAmount) : null,
      premiumAmount: input.premiumAmount != null ? toApi(input.premiumAmount) : null,
    };
  });
  assertBasicIncluded(catalog, new Set(selections.map((selection) => selection.coverageId)));
  return selections;
}

async function assertCoveredItem(db: TenantClient, clientId: string, coveredItemId: string) {
  const item = await repo.findCoveredItemRef(db, coveredItemId);
  if (!item || item.clientId !== clientId) {
    throw new ValidationError('The covered item does not belong to the proposal client.', {
      coveredItemId,
    });
  }
  if (item.status !== 'ACTIVE') {
    throw new ValidationError(`The covered item "${item.description}" is inactive.`, {
      coveredItemId,
    });
  }
}

async function insertItem(
  db: TenantClient,
  proposal: { id: string; clientId: string; lineId: string },
  input: ProposalItemCreateBody,
  catalog?: Catalog,
) {
  await assertCoveredItem(db, proposal.clientId, input.coveredItemId);
  const coverages = buildCoverages(
    catalog ?? (await repo.findLineCoverages(db, proposal.lineId)),
    input.coverages,
  );
  await repo.createItem(db, {
    proposalId: proposal.id,
    coveredItemId: input.coveredItemId,
    coverages: coverages as Prisma.InputJsonValue,
    notes: input.notes ?? null,
  });
}

/** Revalida itens e coberturas ao enviar: itens ativos do cliente, coberturas ativas do ramo. */
async function revalidateItems(db: TenantClient, row: repo.ProposalDetailRow) {
  if (row.items.length === 0) {
    throw new ValidationError('Add at least one item before sending the proposal.');
  }
  const catalog = await repo.findLineCoverages(db, row.lineId);
  const active = new Map(
    catalog.filter((coverage) => coverage.status === 'ACTIVE').map((c) => [c.id, c]),
  );
  for (const item of row.items) {
    if (item.coveredItem.clientId !== row.clientId || item.coveredItem.status !== 'ACTIVE') {
      throw new ValidationError(
        `The covered item "${item.coveredItem.description}" is inactive or no longer belongs to the client.`,
        { itemId: item.id },
      );
    }
    const selections = item.coverages as CoverageSelection[];
    const missing = selections.find((selection) => !active.has(selection.coverageId));
    if (missing) {
      throw new ValidationError(
        `The coverage "${missing.name}" of "${item.coveredItem.description}" is no longer active in the line.`,
        { itemId: item.id, coverageId: missing.coverageId },
      );
    }
    assertBasicIncluded(catalog, new Set(selections.map((selection) => selection.coverageId)));
  }
}

// ---------- Consultas ----------

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & ProposalsFilter & { sort: Sort<Sortable> },
): Promise<Page<ProposalListItem>> {
  assertCan(ctx, 'proposal', 'read');
  const [rows, total] = await repo.listProposals(
    getTenantPrisma(ctx),
    buildPortfolioScope(ctx),
    {
      q: query.q,
      status: query.status,
      clientId: query.clientId,
      insurerId: query.insurerId,
      lineId: query.lineId,
      producerId: query.producerId,
      agentId: query.agentId,
      startDateFrom: query.startDateFrom ? parseDateOnly(query.startDateFrom) : undefined,
      startDateTo: query.startDateTo ? parseDateOnly(query.startDateTo) : undefined,
    },
    query.sort,
    toSkipTake(query),
  );
  return buildPage(rows.map(toListItem), total, query);
}

export async function getById(ctx: RequestContext, id: string): Promise<ProposalResponse> {
  assertCan(ctx, 'proposal', 'read');
  const db = getTenantPrisma(ctx);
  return toResponse(db, await loadOrFail(db, ctx, id));
}

/** Prévia de IOF, total e parcelas, sem gravar (o frontend nunca calcula sozinho). */
export async function calculate(
  ctx: RequestContext,
  input: ProposalCalculateBody,
): Promise<ProposalCalculateResponse> {
  assertCan(ctx, 'proposal', 'read');
  const line = await repo.findLineRef(getTenantPrisma(ctx), input.lineId);
  if (!line) throw new NotFoundError('Line not found.');
  const pricing = calculatePricing({ ...input, iofRatePercent: line.iofRatePercent });
  return {
    iofRatePercent: toApi(line.iofRatePercent),
    ...pricing,
    installments: planInstallments({
      totalPremium: pricing.totalPremium,
      netPremium: input.netPremium,
      installmentsCount: input.installmentsCount,
      firstDueDate: input.firstDueDate,
    }),
  };
}

// ---------- Criação e edição ----------

async function assertDeal(
  db: TenantClient,
  ctx: RequestContext,
  dealId: string,
  clientId: string,
): Promise<void> {
  const deal = await repo.findDeal(
    db,
    dealId,
    repo.dealScopeWhere(buildPortfolioScope(ctx), ctx.userId),
  );
  if (!deal) throw new ValidationError('Invalid deal.');
  if (deal.stage.kind !== 'OPEN') throw new ValidationError('The deal is not open.');
  if (deal.proposal) throw new ConflictError('The deal already has a proposal.');
  if (deal.clientId !== clientId) {
    throw new ValidationError('The deal must belong to the proposal client.');
  }
}

export async function create(
  ctx: RequestContext,
  input: ProposalCreateBody,
): Promise<ProposalResponse> {
  assertCan(ctx, 'proposal', 'create');
  const db = getTenantPrisma(ctx);
  try {
    return await db.$transaction(
      async (tx) => {
        const client = await loadClient(tx, ctx, input.clientId);
        const insurer = await loadInsurer(tx, input.insurerId);
        const line = await loadLine(tx, input.lineId);
        const { producer, agent } = await resolveParties(tx, ctx, input, client.producerId);
        const percents = resolvePercents(input, {
          insurerDefault: insurer.defaultCommissionRatePercent,
          agent,
          producer,
        });
        assertDates(input.startDate, input.endDate, input.validUntil);
        if (input.dealId) await assertDeal(tx, ctx, input.dealId, client.id);

        const pricing = calculatePricing({ ...input, iofRatePercent: line.iofRatePercent });
        const number = await nextSequenceNumber(tx, ctx.brokerageId, 'PRP');
        const created = await repo.createProposal(tx, {
          number,
          clientId: client.id,
          insurerId: insurer.id,
          lineId: line.id,
          agentId: agent?.id ?? null,
          producerId: producer?.id ?? null,
          dealId: input.dealId ?? null,
          status: 'DRAFT',
          insurerProposalNumber: input.insurerProposalNumber ?? null,
          startDate: parseDateOnly(input.startDate),
          endDate: parseDateOnly(input.endDate),
          validUntil: input.validUntil ? parseDateOnly(input.validUntil) : null,
          netPremium: toApi(input.netPremium),
          policyFee: toApi(input.policyFee),
          ...pricing,
          installmentsCount: input.installmentsCount,
          paymentMethod: input.paymentMethod,
          firstDueDate: parseDateOnly(input.firstDueDate),
          ...percents,
          notes: input.notes ?? null,
          createdById: ctx.userId,
        });

        if (input.items?.length) {
          const catalog = await repo.findLineCoverages(tx, line.id);
          const proposal = { id: created.id, clientId: client.id, lineId: line.id };
          for (const item of input.items) await insertItem(tx, proposal, item, catalog);
        }

        const row = await reload(tx, created.id);
        await audit.record(tx, ctx, {
          action: 'proposal.create',
          entityType: 'proposal',
          entityId: row.id,
          after: snapshot(row),
        });
        return toResponse(tx, row);
      },
      { timeout: 20_000 },
    );
  } catch (error) {
    if (input.dealId && isUniqueViolation(error)) {
      throw new ConflictError('The deal already has a proposal.');
    }
    throw error;
  }
}

export async function update(
  ctx: RequestContext,
  id: string,
  input: ProposalUpdateBody,
): Promise<ProposalResponse> {
  assertCan(ctx, 'proposal', 'update');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await loadOrFail(tx, ctx, id);
    if (before.status !== 'DRAFT') throw new ConflictError(NOT_DRAFT);

    const hasItems = before.items.length > 0;
    const clientChanged = input.clientId !== undefined && input.clientId !== before.clientId;
    const lineChanged = input.lineId !== undefined && input.lineId !== before.lineId;
    const insurerChanged = input.insurerId !== undefined && input.insurerId !== before.insurerId;
    if (hasItems && (clientChanged || lineChanged)) {
      throw new ValidationError(
        'Remove the items before changing the client or the line of the proposal.',
      );
    }

    const client = clientChanged ? await loadClient(tx, ctx, input.clientId!) : null;
    const insurer = await loadInsurer(tx, input.insurerId ?? before.insurerId, !insurerChanged);
    const line = await loadLine(tx, input.lineId ?? before.lineId, !lineChanged);
    const { producer, agent } = await resolveParties(tx, ctx, input, null, {
      producerId: before.producerId,
      agentId: before.agentId,
    });
    const percents = resolvePercents(input, {
      insurerDefault: insurer.defaultCommissionRatePercent,
      agent,
      producer,
      current: {
        commissionRatePercent: before.commissionRatePercent,
        agentSharePercent: before.agentSharePercent,
        producerSharePercent: before.producerSharePercent,
        insurerChanged,
        agentChanged: (agent?.id ?? null) !== before.agentId,
        producerChanged: (producer?.id ?? null) !== before.producerId,
      },
    });

    const startDate = input.startDate ?? formatDateOnly(before.startDate);
    const endDate = input.endDate ?? formatDateOnly(before.endDate);
    assertDates(startDate, endDate, input.validUntil);

    const netPremium = input.netPremium ?? toApi(before.netPremium);
    const policyFee = input.policyFee ?? toApi(before.policyFee);
    const pricing = calculatePricing({
      netPremium,
      policyFee,
      iofRatePercent: line.iofRatePercent,
    });

    const data: Prisma.ProposalUncheckedUpdateManyInput = {
      clientId: client?.id,
      insurerId: insurer.id,
      lineId: line.id,
      agentId: agent?.id ?? null,
      producerId: producer?.id ?? null,
      insurerProposalNumber: input.insurerProposalNumber,
      startDate: parseDateOnly(startDate),
      endDate: parseDateOnly(endDate),
      validUntil:
        input.validUntil === undefined
          ? undefined
          : input.validUntil
            ? parseDateOnly(input.validUntil)
            : null,
      netPremium: toApi(netPremium),
      policyFee: toApi(policyFee),
      ...pricing,
      installmentsCount: input.installmentsCount,
      paymentMethod: input.paymentMethod,
      firstDueDate: input.firstDueDate ? parseDateOnly(input.firstDueDate) : undefined,
      ...percents,
      notes: input.notes,
    };
    if (!(await repo.updateProposalIfStatus(tx, id, 'DRAFT', data))) {
      throw new ConflictError(NOT_DRAFT);
    }

    const after = await reload(tx, id);
    await audit.record(tx, ctx, {
      action: 'proposal.update',
      entityType: 'proposal',
      entityId: id,
      before: snapshot(before),
      after: snapshot(after),
    });
    return toResponse(tx, after);
  });
}

export async function remove(ctx: RequestContext, id: string): Promise<void> {
  assertCan(ctx, 'proposal', 'delete');
  await getTenantPrisma(ctx).$transaction(async (tx) => {
    const row = await loadOrFail(tx, ctx, id);
    if (row.status !== 'DRAFT') throw new ConflictError('Only draft proposals can be deleted.');
    // Agente e produtor só excluem os rascunhos que criaram (PRD, seção 2.3).
    if ((ctx.role === 'agent' || ctx.role === 'producer') && row.createdById !== ctx.userId) {
      throw new ForbiddenError('You can only delete the proposals you created.');
    }
    // Soft delete libera a negociação e devolve a renovação vinculada para PENDING.
    const ok = await repo.updateProposalIfStatus(tx, id, 'DRAFT', {
      deletedAt: new Date(),
      dealId: null,
      renewalId: null,
    });
    if (!ok) throw new ConflictError(RACE);
    if (row.renewalId) await repo.reopenRenewal(tx, row.renewalId);
    await audit.record(tx, ctx, {
      action: 'proposal.delete',
      entityType: 'proposal',
      entityId: id,
      before: snapshot(row),
    });
  });
}

// ---------- Itens ----------

async function loadDraftForItems(tx: TenantClient, ctx: RequestContext, id: string) {
  const row = await loadOrFail(tx, ctx, id);
  if (row.status !== 'DRAFT') throw new ConflictError(NOT_DRAFT);
  return row;
}

async function finishItemChange(
  tx: TenantClient,
  ctx: RequestContext,
  before: repo.ProposalDetailRow,
  action: string,
): Promise<ProposalResponse> {
  // Toca a proposta: garante que ela continua em rascunho e atualiza `updatedAt`.
  if (!(await repo.updateProposalIfStatus(tx, before.id, 'DRAFT', { updatedAt: new Date() }))) {
    throw new ConflictError(NOT_DRAFT);
  }
  const after = await reload(tx, before.id);
  await audit.record(tx, ctx, {
    action,
    entityType: 'proposal',
    entityId: before.id,
    before: { items: snapshot(before).items },
    after: { items: snapshot(after).items },
  });
  return toResponse(tx, after);
}

export async function addItem(
  ctx: RequestContext,
  id: string,
  input: ProposalItemCreateBody,
): Promise<ProposalResponse> {
  assertCan(ctx, 'proposal', 'update');
  try {
    return await getTenantPrisma(ctx).$transaction(async (tx) => {
      const before = await loadDraftForItems(tx, ctx, id);
      if (before.items.some((item) => item.coveredItemId === input.coveredItemId)) {
        throw new ConflictError('The covered item is already in the proposal.');
      }
      await insertItem(tx, before, input);
      return finishItemChange(tx, ctx, before, 'proposal.item_add');
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError('The covered item is already in the proposal.');
    }
    throw error;
  }
}

export async function updateItem(
  ctx: RequestContext,
  id: string,
  itemId: string,
  input: ProposalItemUpdateBody,
): Promise<ProposalResponse> {
  assertCan(ctx, 'proposal', 'update');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await loadDraftForItems(tx, ctx, id);
    const item = before.items.find((candidate) => candidate.id === itemId);
    if (!item) throw new NotFoundError('Proposal item not found.');
    const coverages = buildCoverages(
      await repo.findLineCoverages(tx, before.lineId),
      input.coverages,
    );
    await repo.updateItem(tx, itemId, {
      coverages: coverages as Prisma.InputJsonValue,
      notes: input.notes,
    });
    return finishItemChange(tx, ctx, before, 'proposal.item_update');
  });
}

export async function removeItem(ctx: RequestContext, id: string, itemId: string): Promise<void> {
  assertCan(ctx, 'proposal', 'update');
  await getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await loadDraftForItems(tx, ctx, id);
    if (!before.items.some((candidate) => candidate.id === itemId)) {
      throw new NotFoundError('Proposal item not found.');
    }
    await repo.deleteItem(tx, itemId);
    await finishItemChange(tx, ctx, before, 'proposal.item_remove');
  });
}

// ---------- Status ----------

const STATUS_ACTION = {
  SENT: 'submit',
  UNDER_ANALYSIS: 'approve',
  APPROVED: 'approve',
  REJECTED: 'reject',
  CANCELLED: 'cancel',
} as const;

export async function changeStatus(
  ctx: RequestContext,
  id: string,
  input: ProposalStatusBody,
): Promise<ProposalResponse> {
  assertCan(ctx, 'proposal', STATUS_ACTION[input.status]);
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const before = await loadOrFail(tx, ctx, id);
    const from = before.status;
    if (!PROPOSAL_TRANSITIONS[from].includes(input.status)) {
      throw new ConflictError(`Invalid status transition: ${from} → ${input.status}.`);
    }

    const now = new Date();
    const data: Prisma.ProposalUncheckedUpdateManyInput = { status: input.status };
    switch (input.status) {
      case 'SENT':
        await revalidateItems(tx, before);
        if (before.validUntil && formatDateOnly(before.validUntil) < todayInSaoPaulo()) {
          throw new ValidationError('The validity date has passed; update it before sending.');
        }
        data.sentAt = now;
        break;
      case 'APPROVED':
        data.decidedAt = now;
        if (input.insurerProposalNumber !== undefined) {
          data.insurerProposalNumber = input.insurerProposalNumber;
        }
        break;
      case 'REJECTED':
        data.decidedAt = now;
        data.rejectionReason = input.reason;
        break;
      case 'CANCELLED':
        data.cancellationReason = input.reason;
        break;
      case 'UNDER_ANALYSIS':
        break;
    }
    const releasesRenewal = input.status === 'REJECTED' || input.status === 'CANCELLED';
    if (releasesRenewal && before.renewalId) data.renewalId = null;

    if (!(await repo.updateProposalIfStatus(tx, id, from, data))) throw new ConflictError(RACE);
    if (releasesRenewal && before.renewalId) await repo.reopenRenewal(tx, before.renewalId);

    const after = await reload(tx, id);
    await audit.record(tx, ctx, {
      action: 'proposal.status_change',
      entityType: 'proposal',
      entityId: id,
      before: { status: from, renewalId: before.renewalId },
      after: {
        status: after.status,
        renewalId: after.renewalId,
        reason: 'reason' in input ? input.reason : undefined,
        insurerProposalNumber: after.insurerProposalNumber,
      },
    });
    return toResponse(tx, after);
  });
}

// ---------- Duplicar ----------

export async function duplicate(ctx: RequestContext, id: string): Promise<ProposalResponse> {
  assertCan(ctx, 'proposal', 'create');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const source = await loadOrFail(tx, ctx, id);
    const today = todayInSaoPaulo();
    const validUntil =
      source.validUntil && formatDateOnly(source.validUntil) >= today ? source.validUntil : null;

    const number = await nextSequenceNumber(tx, ctx.brokerageId, 'PRP');
    const created = await repo.createProposal(tx, {
      number,
      clientId: source.clientId,
      insurerId: source.insurerId,
      lineId: source.lineId,
      agentId: source.agentId,
      producerId: source.producerId,
      status: 'DRAFT',
      startDate: source.startDate,
      endDate: source.endDate,
      validUntil,
      netPremium: source.netPremium,
      policyFee: source.policyFee,
      iofAmount: source.iofAmount,
      totalPremium: source.totalPremium,
      installmentsCount: source.installmentsCount,
      paymentMethod: source.paymentMethod,
      firstDueDate: source.firstDueDate,
      commissionRatePercent: source.commissionRatePercent,
      agentSharePercent: source.agentSharePercent,
      producerSharePercent: source.producerSharePercent,
      notes: source.notes,
      createdById: ctx.userId,
    });
    for (const item of source.items) {
      await repo.createItem(tx, {
        proposalId: created.id,
        coveredItemId: item.coveredItemId,
        coverages: item.coverages as Prisma.InputJsonValue,
        notes: item.notes,
      });
    }

    const row = await reload(tx, created.id);
    await audit.record(tx, ctx, {
      action: 'proposal.duplicate',
      entityType: 'proposal',
      entityId: row.id,
      after: { ...snapshot(row), duplicatedFrom: source.id },
    });
    return toResponse(tx, row);
  });
}

// ---------- Expiração (job diário `proposals.expire`, ligado ao worker na Sprint 11) ----------

/**
 * `SENT/UNDER_ANALYSIS/APPROVED` com `validUntil < hoje` → `EXPIRED`; a renovação vinculada volta
 * a `PENDING`. Idempotente: cada linha muda só se ainda estiver no status lido.
 */
export async function expireDue(
  ctx: RequestContext,
  today: string = todayInSaoPaulo(),
): Promise<number> {
  assertCan(ctx, 'proposal', 'cancel');
  return getTenantPrisma(ctx).$transaction(async (tx) => {
    const rows = await repo.findExpirable(tx, parseDateOnly(today));
    let expired = 0;
    for (const row of rows) {
      const ok = await repo.updateProposalIfStatus(tx, row.id, row.status as ProposalStatus, {
        status: 'EXPIRED',
        renewalId: null,
      });
      if (!ok) continue;
      expired += 1;
      if (row.renewalId) await repo.reopenRenewal(tx, row.renewalId);
      await audit.record(tx, ctx, {
        action: 'proposal.expire',
        entityType: 'proposal',
        entityId: row.id,
        before: { status: row.status, renewalId: row.renewalId },
        after: { status: 'EXPIRED', renewalId: null },
      });
    }
    return expired;
  });
}
