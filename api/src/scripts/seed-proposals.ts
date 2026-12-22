// Etapa do seed de demonstração (PRD, seção 8.22) com propostas, apólices e parcelas (Sprint 9).
// Toda escrita passa pelos SERVIÇOS com o contexto de sistema; as leituras de apoio (clientes com
// itens, ramos, seguradoras) usam o cliente de tenant.
import type { Faker } from '@faker-js/faker';
import {
  installmentPayBodySchema,
  PAYMENT_METHODS,
  policyCancelBodySchema,
  proposalCreateBodySchema,
  proposalStatusBodySchema,
  type CoveredItemType,
  type ProposalStatus,
} from '@brokia/shared';
import * as installments from '../modules/policies/installments.service.js';
import * as policies from '../modules/policies/policies.service.js';
import * as proposals from '../modules/proposals/proposals.service.js';
import type { RequestContext } from '../shared/context/request-context.js';
import { addDays, addMonths, todayInSaoPaulo } from '../shared/date/date.js';
import { getTenantPrisma } from '../shared/db/tenant-prisma.js';
import { D, toApi } from '../shared/money/money.js';

/** Destino de cada proposta: um status final ou `POLICY` (aprovada e convertida em apólice). */
type Target = Exclude<ProposalStatus, 'CONVERTED'> | 'POLICY';

/** 180 propostas por corretora, 110 delas convertidas em apólice. */
const DISTRIBUTION: ReadonlyArray<[Target, number]> = [
  ['POLICY', 110],
  ['DRAFT', 15],
  ['SENT', 12],
  ['UNDER_ANALYSIS', 10],
  ['APPROVED', 8],
  ['REJECTED', 10],
  ['CANCELLED', 8],
  ['EXPIRED', 7],
];

const CANCELLED_POLICIES = 8;

/** Ramo usado para cada tipo de item (códigos dos ramos padrão da corretora). */
const LINE_BY_ITEM: Record<CoveredItemType, string> = {
  VEHICLE: 'AUTO',
  PROPERTY: 'RESID',
  LIFE: 'VIDA',
  TRAVEL: 'VIAGEM',
  EQUIPMENT: 'EQUIP',
  CARGO: 'TRANSP',
  LIABILITY: 'RC',
  OTHER: 'EMPRES',
};

const REJECTION_REASONS = [
  'Perfil de risco fora da política de aceitação da seguradora.',
  'Vistoria prévia reprovada.',
  'Documentação incompleta após o prazo.',
];
const CANCELLATION_REASONS = [
  'Cliente desistiu da contratação.',
  'Cliente fechou com outra corretora.',
  'Bem vendido antes do início da vigência.',
];
const POLICY_CANCELLATION_REASONS = [
  'Venda do bem segurado.',
  'Pedido do segurado por inadimplência evitada.',
  'Substituição por nova apólice em outra seguradora.',
];

async function loadSupport(ctx: RequestContext) {
  const db = getTenantPrisma(ctx);
  const [lines, insurers, items] = await Promise.all([
    db.insuranceLine.findMany({
      where: { status: 'ACTIVE' },
      select: {
        id: true,
        code: true,
        coverages: { where: { status: 'ACTIVE' }, select: { id: true, isBasic: true } },
      },
    }),
    db.insurer.findMany({
      where: { status: 'ACTIVE', defaultCommissionRatePercent: { not: null } },
      select: { id: true },
      orderBy: { name: 'asc' },
    }),
    db.coveredItem.findMany({
      where: { status: 'ACTIVE', client: { status: 'ACTIVE' } },
      select: { id: true, type: true, clientId: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);
  return { lines: new Map(lines.map((line) => [line.code, line])), insurers, items };
}

type Support = Awaited<ReturnType<typeof loadSupport>>;

export function money(faker: Faker, min: number, max: number): string {
  return `${faker.number.int({ min, max })}.${String(faker.number.int(99)).padStart(2, '0')}`;
}

function startOffset(faker: Faker, target: Target): number {
  switch (target) {
    case 'POLICY':
      return faker.number.int({ min: -540, max: 180 }); // 18 meses atrás a 6 meses à frente
    case 'REJECTED':
    case 'CANCELLED':
      return faker.number.int({ min: -400, max: 60 });
    case 'DRAFT':
      return faker.number.int({ min: 5, max: 90 });
    default:
      return faker.number.int({ min: -20, max: 120 });
  }
}

/** Corpo de criação: 1 item (ou até 3 do mesmo tipo e cliente), básica + até 2 adicionais. */
function proposalBody(faker: Faker, support: Support, target: Target, today: string) {
  for (;;) {
    const item = faker.helpers.arrayElement(support.items);
    const line = support.lines.get(LINE_BY_ITEM[item.type]);
    if (!line || line.coverages.length === 0) continue;

    const siblings = support.items.filter(
      (other) => other.clientId === item.clientId && other.type === item.type,
    );
    const chosen = faker.helpers.arrayElements(siblings, {
      min: 1,
      max: Math.min(3, siblings.length),
    });
    const basic = line.coverages.find((coverage) => coverage.isBasic);
    const extras = line.coverages.filter((coverage) => !coverage.isBasic);

    const startDate = addDays(today, startOffset(faker, target));
    const validUntil =
      target === 'EXPIRED'
        ? today
        : ['SENT', 'UNDER_ANALYSIS', 'APPROVED'].includes(target) && faker.datatype.boolean()
          ? addDays(today, faker.number.int({ min: 10, max: 60 }))
          : undefined;

    return proposalCreateBodySchema.parse({
      clientId: item.clientId,
      insurerId: faker.helpers.arrayElement(support.insurers).id,
      lineId: line.id,
      startDate,
      endDate: addMonths(startDate, 12),
      validUntil,
      netPremium: money(faker, 450, 9500),
      policyFee: faker.helpers.arrayElement(['0.00', '30.00', '60.00', '90.00']),
      installmentsCount: faker.helpers.arrayElement([1, 1, 2, 3, 4, 5, 6, 10, 12]),
      firstDueDate: addDays(startDate, faker.number.int({ min: 0, max: 10 })),
      paymentMethod: faker.helpers.arrayElement(PAYMENT_METHODS),
      items: chosen.map((covered) => ({
        coveredItemId: covered.id,
        coverages: [
          ...(basic ? [basic] : []),
          ...faker.helpers.arrayElements(extras, { min: basic ? 0 : 1, max: 2 }),
        ].map((coverage) => ({
          coverageId: coverage.id,
          insuredAmount: `${faker.number.int({ min: 5, max: 300 }) * 1000}.00`,
          deductibleAmount: faker.datatype.boolean() ? money(faker, 500, 5000) : undefined,
        })),
      })),
    });
  }
}

async function setStatus(ctx: RequestContext, id: string, body: Record<string, unknown>) {
  await proposals.changeStatus(ctx, id, proposalStatusBodySchema.parse(body));
}

/** Leva a proposta até o status final desejado pelas transições da máquina de estados. */
async function advance(faker: Faker, ctx: RequestContext, id: string, target: Target) {
  if (target === 'DRAFT') return;
  if (target === 'CANCELLED' && faker.datatype.boolean()) {
    await setStatus(ctx, id, {
      status: 'CANCELLED',
      reason: faker.helpers.arrayElement(CANCELLATION_REASONS),
    });
    return;
  }
  await setStatus(ctx, id, { status: 'SENT' });
  if (target === 'SENT' || target === 'EXPIRED') return;

  const analyzed = target === 'UNDER_ANALYSIS' || faker.datatype.boolean();
  if (analyzed) await setStatus(ctx, id, { status: 'UNDER_ANALYSIS' });
  if (target === 'UNDER_ANALYSIS') return;

  if (target === 'REJECTED') {
    await setStatus(ctx, id, {
      status: 'REJECTED',
      reason: faker.helpers.arrayElement(REJECTION_REASONS),
    });
    return;
  }
  if (target === 'CANCELLED') {
    await setStatus(ctx, id, {
      status: 'CANCELLED',
      reason: faker.helpers.arrayElement(CANCELLATION_REASONS),
    });
    return;
  }
  await setStatus(ctx, id, {
    status: 'APPROVED',
    insurerProposalNumber: faker.string.numeric(10),
  });
}

/** Paga ~88% das parcelas já vencidas (as demais viram OVERDUE no fim). */
export async function payDueInstallments(
  faker: Faker,
  ctx: RequestContext,
  policyId: string,
  today: string,
) {
  for (const installment of await installments.list(ctx, policyId)) {
    if (installment.dueDate > today || faker.number.float() > 0.88) continue;
    const late = addDays(installment.dueDate, faker.number.int({ min: -3, max: 5 }));
    await installments.pay(
      ctx,
      policyId,
      installment.id,
      installmentPayBodySchema.parse({ paidAt: late > today ? today : late }),
    );
  }
}

export async function seedProposalsAndPolicies(
  ctx: RequestContext,
  faker: Faker,
): Promise<{ proposals: number; policies: number }> {
  const today = todayInSaoPaulo();
  const support = await loadSupport(ctx);
  if (support.items.length === 0 || support.insurers.length === 0) {
    return { proposals: 0, policies: 0 };
  }

  const targets = faker.helpers.shuffle(
    DISTRIBUTION.flatMap(([target, count]) => Array<Target>(count).fill(target)),
  );
  const policyIds: string[] = [];
  let sequence = 0;

  for (const target of targets) {
    const body = proposalBody(faker, support, target, today);
    const proposal = await proposals.create(ctx, body);
    await advance(faker, ctx, proposal.id, target);
    if (target !== 'POLICY') continue;

    sequence += 1;
    const issueDate = addDays(body.startDate, -faker.number.int({ min: 0, max: 10 }));
    const { policy } = await policies.createFromProposal(ctx, {
      proposalId: proposal.id,
      policyNumber: `${faker.string.numeric(4)}.${String(sequence).padStart(6, '0')}`,
      issueDate: issueDate > today ? today : issueDate,
    });
    await payDueInstallments(faker, ctx, policy.id, today);
    policyIds.push(policy.id);
  }

  // Cancela algumas apólices vigentes já iniciadas, com e sem restituição.
  const cancellable: Array<{ id: string; startDate: string; endDate: string }> = [];
  for (const id of policyIds) {
    const policy = await policies.getById(ctx, id);
    if (policy.status === 'ACTIVE' && policy.startDate <= today) cancellable.push(policy);
  }
  for (const policy of faker.helpers.arrayElements(cancellable, CANCELLED_POLICIES)) {
    const last = policy.endDate < today ? policy.endDate : today;
    const cancellationDate = faker.date
      .between({ from: `${policy.startDate}T12:00:00Z`, to: `${last}T12:00:00Z` })
      .toISOString()
      .slice(0, 10);
    const paidNet = (await installments.list(ctx, policy.id))
      .filter((installment) => installment.status === 'PAID')
      .reduce((sum, installment) => sum.plus(installment.netAmount), new D(0));
    const refund = faker.datatype.boolean() ? paidNet.mul(0.3) : new D(0);
    await policies.cancel(
      ctx,
      policy.id,
      policyCancelBodySchema.parse({
        cancellationDate,
        reason: faker.helpers.arrayElement(POLICY_CANCELLATION_REASONS),
        refundNetPremium: toApi(refund.toDecimalPlaces(2, D.ROUND_DOWN)),
      }),
    );
  }

  // Jobs diários (ligados ao worker na Sprint 11): parcelas vencidas e propostas expiradas.
  // As propostas EXPIRED foram criadas com validade "hoje"; expira tomando amanhã como referência.
  await installments.markOverdue(ctx, today);
  await proposals.expireDue(ctx, addDays(today, 1));

  return { proposals: targets.length, policies: policyIds.length };
}
