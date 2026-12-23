// Etapa do seed de demonstração (PRD, seção 8.22) com renovações, endossos e sinistros em todos os
// status (Sprint 11). Toda escrita passa pelos SERVIÇOS com o contexto de sistema; as leituras de
// apoio (apólices, itens, catálogo) usam o cliente de tenant.
import type { Faker } from '@faker-js/faker';
import {
  claimCreateBodySchema,
  claimStatusBodySchema,
  endorsementCreateBodySchema,
  installmentPayBodySchema,
  proposalStatusBodySchema,
  renewalUpdateBodySchema,
  type CoverageSelection,
} from '@brokia/shared';
import * as claims from '../modules/claims/claims.service.js';
import * as endorsements from '../modules/endorsements/endorsements.service.js';
import * as installments from '../modules/policies/installments.service.js';
import * as policies from '../modules/policies/policies.service.js';
import * as proposals from '../modules/proposals/proposals.service.js';
import * as renewals from '../modules/renewals/renewals.service.js';
import type { RequestContext } from '../shared/context/request-context.js';
import { addDays, daysBetween, formatDateOnly, todayInSaoPaulo } from '../shared/date/date.js';
import { basePrisma } from '../shared/db/base-prisma.js';
import { getTenantPrisma } from '../shared/db/tenant-prisma.js';
import { isAppError } from '../shared/errors/domain-errors.js';
import { D, toApi } from '../shared/money/money.js';
import { money } from './seed-proposals.js';

/** Com as do renewals.scan (vencimento em até 60 dias), cerca de 30 renovações por corretora. */
const MANUAL_RENEWALS = 22;

// ---------- Leituras de apoio ----------

async function loadPolicies(ctx: RequestContext) {
  const rows = await getTenantPrisma(ctx).policy.findMany({
    select: {
      id: true,
      status: true,
      clientId: true,
      startDate: true,
      endDate: true,
      cancellationDate: true,
      renewal: { select: { id: true } },
      line: {
        select: {
          coverages: { where: { status: 'ACTIVE' }, select: { id: true, isBasic: true } },
        },
      },
      items: {
        select: {
          id: true,
          status: true,
          coveredItemId: true,
          coverages: true,
          includedAt: true,
          excludedAt: true,
          coveredItem: { select: { type: true } },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map((row) => ({
    ...row,
    startDate: formatDateOnly(row.startDate),
    endDate: formatDateOnly(row.endDate),
    cancellationDate: row.cancellationDate ? formatDateOnly(row.cancellationDate) : null,
  }));
}

type SeedPolicy = Awaited<ReturnType<typeof loadPolicies>>[number];

/** Data aleatória entre `from` e `to` (inclusive). */
function dateBetween(faker: Faker, from: string, to: string): string {
  return addDays(from, faker.number.int({ min: 0, max: Math.max(0, daysBetween(from, to)) }));
}

/** Executa a ação; regra de negócio violada (dado aleatório inadequado) devolve `null`. */
async function attempt<T>(action: () => Promise<T>): Promise<T | null> {
  try {
    return await action();
  } catch (error) {
    if (isAppError(error)) return null;
    throw error;
  }
}

// ---------- Renovações ----------

async function seedRenewals(ctx: RequestContext, faker: Faker, today: string) {
  // Job diário: cria as renovações das apólices vigentes que vencem nos próximos 60 dias.
  await renewals.scan(ctx, today);

  // Renovações manuais de apólices já vencidas.
  const expired = (await loadPolicies(ctx)).filter(
    (policy) => policy.status === 'EXPIRED' && !policy.renewal,
  );
  for (const policy of faker.helpers.arrayElements(expired, MANUAL_RENEWALS)) {
    await renewals.createForPolicy(ctx, policy.id);
  }

  // PLATFORM-SCOPE: seed — gestores e operacionais da corretora para atribuir renovações
  const assignees = await basePrisma.member.findMany({
    where: { brokerageId: ctx.brokerageId, role: { in: ['manager', 'staff'] } },
    select: { userId: true },
  });

  const open = faker.helpers.shuffle(
    await getTenantPrisma(ctx).renewal.findMany({
      where: { status: 'PENDING' },
      select: { id: true, previousPolicy: { select: { id: true, status: true } } },
      orderBy: { createdAt: 'asc' },
    }),
  );
  // Canceladas: só renovações de apólice vigente (o cancelamento da apólice cancela a renovação).
  const toCancel = new Set(
    open
      .filter((renewal) => renewal.previousPolicy.status === 'ACTIVE')
      .slice(0, 2)
      .map((renewal) => renewal.id),
  );
  const plan = [
    ...Array<string>(5).fill('RENEWED'),
    ...Array<string>(4).fill('IN_PROGRESS'),
    ...Array<string>(3).fill('LOST'),
  ];

  let sequence = 0;
  let index = 0;
  for (const renewal of open) {
    const target = toCancel.has(renewal.id) ? 'CANCELLED' : (plan[index++] ?? 'PENDING');
    if (assignees.length > 0 && faker.number.float() < 0.6) {
      await renewals.update(
        ctx,
        renewal.id,
        renewalUpdateBodySchema.parse({
          assignedToUserId: faker.helpers.arrayElement(assignees).userId,
        }),
        { sendEmail: false },
      );
    }

    if (target === 'CANCELLED') {
      const policy = await policies.getById(ctx, renewal.previousPolicy.id);
      await attempt(() =>
        policies.cancel(ctx, policy.id, {
          cancellationDate: policy.startDate > today ? policy.startDate : today,
          reason: 'Segurado vendeu o bem e não deseja renovar.',
          refundNetPremium: '0.00',
        }),
      );
      continue;
    }
    if (target === 'LOST') {
      if (faker.datatype.boolean()) await renewals.startProposal(ctx, renewal.id, {});
      await renewals.markLost(ctx, renewal.id, {
        reason: faker.helpers.arrayElement([
          'Cliente fechou com outra corretora.',
          'Prêmio da renovação acima do esperado pelo cliente.',
          'Cliente desistiu do seguro.',
        ]),
      });
      continue;
    }
    if (target === 'PENDING') continue;

    const proposal = await renewals.startProposal(ctx, renewal.id, {});
    if (target !== 'RENEWED' || proposal.items.length === 0) continue;

    // Proposta de renovação aceita e convertida: a renovação vira RENEWED (e a apólice anterior).
    await proposals.changeStatus(
      ctx,
      proposal.id,
      proposalStatusBodySchema.parse({ status: 'SENT' }),
    );
    await proposals.changeStatus(
      ctx,
      proposal.id,
      proposalStatusBodySchema.parse({
        status: 'APPROVED',
        insurerProposalNumber: faker.string.numeric(10),
      }),
    );
    sequence += 1;
    const issueDate = addDays(proposal.startDate, -faker.number.int({ min: 5, max: 20 }));
    const { policy } = await policies.createFromProposal(ctx, {
      proposalId: proposal.id,
      policyNumber: `${faker.string.numeric(4)}.R${String(sequence).padStart(5, '0')}`,
      issueDate: issueDate > today ? today : issueDate,
    });
    for (const installment of await installments.list(ctx, policy.id)) {
      if (installment.dueDate > today) continue;
      await installments.pay(
        ctx,
        policy.id,
        installment.id,
        installmentPayBodySchema.parse({ paidAt: installment.dueDate }),
      );
    }
  }
}

// ---------- Endossos ----------

type EndorsementTarget = 'DRAFT' | 'REQUESTED' | 'ISSUED' | 'REJECTED' | 'CANCELLED';
type EndorsementKind =
  'CADASTRAL' | 'CHARGE' | 'REFUND' | 'ITEM_INCLUSION' | 'ITEM_EXCLUSION' | 'COVERAGE_CHANGE';

const ENDORSEMENT_PLAN: ReadonlyArray<[EndorsementKind, EndorsementTarget]> = [
  ['CADASTRAL', 'ISSUED'],
  ['CADASTRAL', 'ISSUED'],
  ['CHARGE', 'ISSUED'],
  ['CHARGE', 'ISSUED'],
  ['REFUND', 'ISSUED'],
  ['ITEM_INCLUSION', 'ISSUED'],
  ['ITEM_INCLUSION', 'ISSUED'],
  ['ITEM_EXCLUSION', 'ISSUED'],
  ['COVERAGE_CHANGE', 'ISSUED'],
  ['COVERAGE_CHANGE', 'ISSUED'],
  ['CADASTRAL', 'DRAFT'],
  ['COVERAGE_CHANGE', 'DRAFT'],
  ['CHARGE', 'REQUESTED'],
  ['ITEM_INCLUSION', 'REQUESTED'],
  ['CHARGE', 'REJECTED'],
  ['CADASTRAL', 'CANCELLED'],
  // Volume da seção 8.22: 25 endossos por corretora.
  ['CADASTRAL', 'ISSUED'],
  ['CHARGE', 'ISSUED'],
  ['REFUND', 'ISSUED'],
  ['ITEM_EXCLUSION', 'ISSUED'],
  ['COVERAGE_CHANGE', 'ISSUED'],
  ['ITEM_INCLUSION', 'DRAFT'],
  ['REFUND', 'REQUESTED'],
  ['COVERAGE_CHANGE', 'REJECTED'],
  ['CHARGE', 'CANCELLED'],
];

const CADASTRAL_FIELDS = ['Endereço de pernoite', 'Telefone do segurado', 'Condutor principal'];

/** Corpo do endosso para a apólice, ou `null` se ela não serve para o tipo pedido. */
async function endorsementBody(
  ctx: RequestContext,
  faker: Faker,
  policy: SeedPolicy,
  kind: EndorsementKind,
  today: string,
) {
  const effectiveDate =
    today < policy.startDate ? policy.startDate : today > policy.endDate ? policy.endDate : today;
  const charge = () => ({
    premiumDelta: money(faker, 60, 900),
    installmentsCount: faker.helpers.arrayElement([1, 2, 3]),
    firstDueDate: addDays(effectiveDate, faker.number.int({ min: 5, max: 20 })),
  });
  const base = { policyId: policy.id, effectiveDate, premiumDelta: '0' };
  const active = policy.items.filter((item) => item.status === 'ACTIVE');
  const basic = policy.line.coverages.find((coverage) => coverage.isBasic);
  const insured = () => `${faker.number.int({ min: 5, max: 300 }) * 1000}.00`;

  switch (kind) {
    case 'CADASTRAL': {
      const field = faker.helpers.arrayElement(CADASTRAL_FIELDS);
      return {
        ...base,
        type: 'CADASTRAL',
        description: `Atualização cadastral: ${field.toLowerCase()}.`,
        changes: {
          fields: [
            {
              field,
              from: faker.location.streetAddress(),
              to: faker.location.streetAddress(),
            },
          ],
        },
      };
    }
    case 'CHARGE':
      return {
        ...base,
        ...charge(),
        type: 'PREMIUM_ADJUSTMENT',
        description: 'Ajuste de prêmio por agravamento do risco.',
        changes: {},
      };
    case 'REFUND': {
      const paid = (await installments.list(ctx, policy.id))
        .filter((installment) => installment.status === 'PAID')
        .reduce((sum, installment) => sum.plus(installment.netAmount), new D(0));
      const refund = paid.mul(0.1).toDecimalPlaces(2, D.ROUND_DOWN);
      if (refund.lt(1)) return null;
      return {
        ...base,
        premiumDelta: toApi(refund.neg()),
        type: 'PREMIUM_ADJUSTMENT',
        description: 'Restituição por redução do risco.',
        changes: {},
      };
    }
    case 'ITEM_INCLUSION': {
      const types = new Set(active.map((item) => item.coveredItem.type));
      const taken = new Set(
        policy.items.filter((item) => item.status === 'ACTIVE').map((i) => i.coveredItemId),
      );
      const candidates = await getTenantPrisma(ctx).coveredItem.findMany({
        where: { clientId: policy.clientId, status: 'ACTIVE', type: { in: [...types] } },
        select: { id: true },
      });
      const free = candidates.filter((candidate) => !taken.has(candidate.id));
      if (free.length === 0 || !basic) return null;
      return {
        ...base,
        ...charge(),
        type: 'ITEM_INCLUSION',
        description: 'Inclusão de item na apólice.',
        changes: {
          coveredItemId: faker.helpers.arrayElement(free).id,
          coverages: [{ coverageId: basic.id, insuredAmount: insured() }],
        },
      };
    }
    case 'ITEM_EXCLUSION': {
      if (active.length < 2) return null;
      return {
        ...base,
        type: 'ITEM_EXCLUSION',
        description: 'Exclusão de item vendido pelo segurado.',
        changes: { policyItemId: faker.helpers.arrayElement(active).id },
      };
    }
    case 'COVERAGE_CHANGE': {
      const item = active[0];
      if (!item) return null;
      const current = new Set((item.coverages as CoverageSelection[]).map((c) => c.coverageId));
      const extra = policy.line.coverages.find(
        (coverage) => !coverage.isBasic && !current.has(coverage.id),
      );
      const upsert = extra
        ? [{ coverageId: extra.id, insuredAmount: insured() }]
        : basic && current.has(basic.id)
          ? [{ coverageId: basic.id, insuredAmount: insured() }]
          : [];
      if (upsert.length === 0) return null;
      return {
        ...base,
        ...(faker.datatype.boolean() ? charge() : {}),
        type: 'COVERAGE_CHANGE',
        description: extra ? 'Inclusão de cobertura adicional.' : 'Alteração do capital segurado.',
        changes: { policyItemId: item.id, upsert, remove: [] },
      };
    }
  }
}

async function seedEndorsements(ctx: RequestContext, faker: Faker, today: string) {
  let created = 0;
  for (const [kind, target] of ENDORSEMENT_PLAN) {
    const pool = faker.helpers.shuffle(
      (await loadPolicies(ctx)).filter((policy) => policy.status === 'ACTIVE'),
    );
    for (const policy of pool.slice(0, 25)) {
      const raw = await endorsementBody(ctx, faker, policy, kind, today);
      if (!raw) continue;
      const endorsement = await attempt(() =>
        endorsements.create(ctx, endorsementCreateBodySchema.parse(raw)),
      );
      if (!endorsement) continue;
      created += 1;

      const reason = (text: string) => ({ reason: text });
      if (target === 'DRAFT') break;
      if (target === 'CANCELLED') {
        await endorsements.changeStatus(ctx, endorsement.id, {
          status: 'CANCELLED',
          ...reason('Segurado desistiu da alteração.'),
        });
        break;
      }
      if (target !== 'ISSUED' || faker.datatype.boolean()) {
        await endorsements.changeStatus(ctx, endorsement.id, { status: 'REQUESTED' });
      }
      if (target === 'REJECTED') {
        await endorsements.changeStatus(ctx, endorsement.id, {
          status: 'REJECTED',
          ...reason('Seguradora recusou o agravamento.'),
        });
      }
      if (target === 'ISSUED') {
        const issueDate = endorsement.effectiveDate < today ? endorsement.effectiveDate : today;
        await endorsements.issue(ctx, endorsement.id, {
          insurerEndorsementNumber: faker.string.numeric(8),
          issueDate,
        });
      }
      break;
    }
  }
  return created;
}

// ---------- Sinistros ----------

type ClaimTarget =
  | 'REPORTED'
  | 'UNDER_ANALYSIS'
  | 'PENDING_DOCUMENTS'
  | 'APPROVED'
  | 'DENIED'
  | 'PAID'
  | 'CLOSED'
  | 'WITHDRAWN';

const CLAIM_PLAN: ReadonlyArray<[ClaimTarget, number]> = [
  // Volume da seção 8.22: 40 sinistros por corretora.
  ['REPORTED', 6],
  ['UNDER_ANALYSIS', 5],
  ['PENDING_DOCUMENTS', 4],
  ['APPROVED', 4],
  ['DENIED', 4],
  ['PAID', 6],
  ['CLOSED', 7],
  ['WITHDRAWN', 4],
];

const CLAIM_DESCRIPTIONS: Record<string, string[]> = {
  VEHICLE: [
    'Colisão traseira em semáforo; danos no para-choque e na tampa do porta-malas.',
    'Roubo do veículo em via pública durante a noite.',
    'Alagamento após chuva forte; motor danificado.',
  ],
  PROPERTY: [
    'Danos elétricos causados por queda de raio.',
    'Vazamento de tubulação com danos ao piso e às paredes.',
    'Incêndio na cozinha com perda de eletrodomésticos.',
  ],
  OTHER: ['Dano acidental ao bem segurado durante o uso.', 'Furto qualificado do bem segurado.'],
};

/** Janela em que o item estava coberto (vigência, inclusão/exclusão e cancelamento), até hoje. */
function coveredWindow(policy: SeedPolicy, item: SeedPolicy['items'][number], today: string) {
  const included = formatDateOnly(item.includedAt);
  let from = policy.startDate > included ? policy.startDate : included;
  let to = policy.endDate < today ? policy.endDate : today;
  if (item.excludedAt) {
    const last = addDays(formatDateOnly(item.excludedAt), -1);
    if (last < to) to = last;
  }
  if (policy.cancellationDate) {
    const last = addDays(policy.cancellationDate, -1);
    if (last < to) to = last;
  }
  if (from > to) return null;
  // Ocorrências recentes (até 18 meses atrás) para a lista parecer viva.
  const oldest = addDays(today, -540);
  if (from < oldest) from = oldest;
  return from <= to ? { from, to } : null;
}

async function seedClaims(ctx: RequestContext, faker: Faker, today: string) {
  const pool = (await loadPolicies(ctx)).filter((policy) => policy.startDate <= today);
  const targets = faker.helpers.shuffle(
    CLAIM_PLAN.flatMap(([target, count]) => Array<ClaimTarget>(count).fill(target)),
  );
  let created = 0;

  for (const target of targets) {
    let claim = null;
    for (let tries = 0; tries < 20 && !claim; tries += 1) {
      const policy = faker.helpers.arrayElement(pool);
      const item = faker.helpers.arrayElement(policy.items);
      const window = coveredWindow(policy, item, today);
      if (!window) continue;
      // Sinistros em andamento são recentes; os finalizados podem ser mais antigos.
      const recent = ['REPORTED', 'UNDER_ANALYSIS', 'PENDING_DOCUMENTS'].includes(target);
      const from = recent && addDays(today, -60) > window.from ? addDays(today, -60) : window.from;
      if (from > window.to) continue;
      const occurrenceDate = dateBetween(faker, from, window.to);
      const reported = addDays(occurrenceDate, faker.number.int({ min: 0, max: 5 }));
      const descriptions =
        CLAIM_DESCRIPTIONS[item.coveredItem.type] ?? CLAIM_DESCRIPTIONS['OTHER']!;
      claim = await attempt(() =>
        claims.create(
          ctx,
          claimCreateBodySchema.parse({
            policyId: policy.id,
            policyItemId: item.id,
            occurrenceDate,
            reportedDate: reported > today ? today : reported,
            description: faker.helpers.arrayElement(descriptions),
            location: `${faker.location.street()}, ${faker.location.city()}`,
            claimedAmount: faker.datatype.boolean() ? money(faker, 800, 40000) : undefined,
            insurerClaimNumber: faker.datatype.boolean() ? faker.string.numeric(9) : undefined,
          }),
        ),
      );
    }
    if (!claim) continue;
    created += 1;

    const move = (body: Record<string, unknown>) =>
      claims.changeStatus(ctx, claim.id, claimStatusBodySchema.parse(body));
    if (faker.number.float() < 0.4) {
      await claims.addNote(ctx, claim.id, {
        note: faker.helpers.arrayElement([
          'Cliente enviou fotos do dano pelo WhatsApp.',
          'Vistoria agendada com a seguradora.',
          'Segurado informou que o boletim de ocorrência já foi registrado.',
        ]),
      });
    }
    if (target === 'REPORTED') continue;
    if (target === 'WITHDRAWN') {
      if (faker.datatype.boolean()) await move({ status: 'UNDER_ANALYSIS' });
      await move({ status: 'WITHDRAWN', note: 'Segurado decidiu arcar com o prejuízo.' });
      continue;
    }

    await move({ status: 'UNDER_ANALYSIS', note: 'Sinistro aberto na seguradora.' });
    if (target === 'UNDER_ANALYSIS') continue;
    if (target === 'PENDING_DOCUMENTS' || faker.number.float() < 0.3) {
      await move({
        status: 'PENDING_DOCUMENTS',
        note: 'Seguradora pediu orçamento e boletim de ocorrência.',
      });
      if (target === 'PENDING_DOCUMENTS') continue;
      await move({ status: 'UNDER_ANALYSIS', note: 'Documentos entregues.' });
    }

    const denied = target === 'DENIED' || (target === 'CLOSED' && faker.datatype.boolean());
    if (denied) {
      await move({
        status: 'DENIED',
        deniedReason: faker.helpers.arrayElement([
          'Evento não coberto pelas condições gerais.',
          'Falta de comprovação do evento.',
        ]),
      });
      if (target === 'CLOSED') await move({ status: 'CLOSED', note: 'Encerrado após a negativa.' });
      continue;
    }

    const approved = new D(claim.claimedAmount ?? money(faker, 1500, 30000));
    const deductible = faker.datatype.boolean() ? approved.mul(0.1) : null;
    await move({
      status: 'APPROVED',
      approvedAmount: toApi(approved),
      deductibleAmount: deductible ? toApi(deductible.toDecimalPlaces(2, D.ROUND_DOWN)) : undefined,
    });
    if (target === 'APPROVED') continue;

    const paid = deductible ? approved.minus(deductible) : approved;
    await move({
      status: 'PAID',
      paidAmount: toApi(paid.toDecimalPlaces(2, D.ROUND_DOWN)),
      paidDate: dateBetween(faker, claim.occurrenceDate, today),
    });
    if (target === 'CLOSED') await move({ status: 'CLOSED', note: 'Indenização recebida.' });
  }
  return created;
}

// ---------- Etapa ----------

export async function seedPostSale(
  ctx: RequestContext,
  faker: Faker,
): Promise<{ renewals: number; endorsements: number; claims: number }> {
  const today = todayInSaoPaulo();
  // Jobs diários antes: apólices vencidas viram EXPIRED.
  await policies.expireDue(ctx, today);

  await seedRenewals(ctx, faker, today);
  const endorsementsCreated = await seedEndorsements(ctx, faker, today);
  const claimsCreated = await seedClaims(ctx, faker, today);

  // Parcelas vencidas das apólices de renovação e dos endossos com cobrança (sem avisos).
  await installments.markOverdue(ctx, today);

  const renewalsCount = await getTenantPrisma(ctx).renewal.count();
  return { renewals: renewalsCount, endorsements: endorsementsCreated, claims: claimsCreated };
}
