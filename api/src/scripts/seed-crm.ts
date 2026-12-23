// Etapa do seed de demonstração (PRD, seção 8.22) com o CRM (Sprint 15): negociações em todas as
// etapas do funil e atividades de todos os tipos. Tudo nasce pelos serviços, em nome dos usuários
// de demonstração (gerente, operacional, agente e produtores), para que responsável, autor da
// atividade e escopo de carteira fiquem como no uso real. Ganhos e perdidos chegam pelo "mover".
import type { Faker } from '@faker-js/faker';
import {
  activityCreateBodySchema,
  activityUpdateBodySchema,
  dealCreateBodySchema,
  dealMoveBodySchema,
  type DealActivityType,
} from '@brokia/shared';
import * as crm from '../modules/crm/crm.service.js';
import type { RequestContext } from '../shared/context/request-context.js';
import { resolveUserContext } from '../shared/context/resolve-user-context.js';
import { addDays, todayInSaoPaulo } from '../shared/date/date.js';
import { basePrisma } from '../shared/db/base-prisma.js';
import { getTenantPrisma } from '../shared/db/tenant-prisma.js';

/** Volume da seção 8.22: 60 negociações por corretora (8 ganhas, 6 perdidas, o resto em aberto). */
const TOTAL_DEALS = 60;
const DEALS_PER_CLOSED_STAGE = { WON: 8, LOST: 6 } as const;

/** Negociações por etapa: as fechadas têm número fixo; as abertas dividem o resto (funil). */
function dealsPerStage(stages: ReadonlyArray<{ kind: string }>): number[] {
  const closed = stages.reduce(
    (sum, stage) =>
      sum + (stage.kind === 'OPEN' ? 0 : DEALS_PER_CLOSED_STAGE[stage.kind as 'WON' | 'LOST']),
    0,
  );
  const openCount = stages.filter((stage) => stage.kind === 'OPEN').length;
  const remaining = Math.max(0, TOTAL_DEALS - closed);
  const base = openCount > 0 ? Math.floor(remaining / openCount) : 0;
  let extra = openCount > 0 ? remaining - base * openCount : 0;
  return stages.map((stage) => {
    if (stage.kind !== 'OPEN') return DEALS_PER_CLOSED_STAGE[stage.kind as 'WON' | 'LOST'];
    if (extra > 0) {
      extra -= 1;
      return base + 1;
    }
    return base;
  });
}

const LOST_REASONS = [
  'Cliente fechou com outra corretora pelo preço.',
  'Prêmio acima do orçamento do cliente.',
  'Cliente desistiu de contratar o seguro.',
  'Seguradora recusou o risco.',
  'Sem retorno do cliente após três contatos.',
];

const ACTIVITY_TEXT: Record<DealActivityType, string[]> = {
  NOTE: [
    'Cliente prefere franquia reduzida, mesmo com prêmio maior.',
    'Pediu para incluir carro reserva de 15 dias.',
    'Comparando com a renovação da seguradora atual.',
    'Indicação de cliente da carteira.',
  ],
  CALL: [
    'Ligação para levantar os dados do bem segurado.',
    'Retorno sobre a cotação enviada; ficou de avaliar.',
    'Cliente pediu desconto à vista.',
  ],
  EMAIL: [
    'Cotação enviada com três seguradoras.',
    'Enviada a lista de documentos para a vistoria.',
    'Resumo das coberturas e franquias enviado.',
  ],
  MEETING: [
    'Reunião para apresentar as opções de cobertura.',
    'Visita ao local de risco com o cliente.',
  ],
  TASK: [
    'Cobrar documentos pendentes.',
    'Agendar vistoria prévia.',
    'Enviar proposta revisada.',
    'Confirmar forma de pagamento.',
  ],
};

interface Actor {
  ctx: RequestContext;
  /** Clientes ativos que o usuário enxerga (com o produtor de cada um). */
  clients: Array<{ id: string; name: string; producerId: string | null }>;
}

/**
 * Contextos dos usuários de demonstração que vendem: gerente, operacional, agentes e produtores com
 * vínculo (agent2 não tem cadastro de agente e fica de fora).
 */
async function loadActors(brokerageId: string): Promise<Actor[]> {
  // PLATFORM-SCOPE: seed — membros da corretora de demonstração
  const members = await basePrisma.member.findMany({
    where: { brokerageId, role: { in: ['manager', 'staff', 'agent', 'producer'] } },
    select: { userId: true },
    orderBy: { createdAt: 'asc' },
  });
  const actors: Actor[] = [];
  for (const member of members) {
    const ctx = await resolveUserContext({
      userId: member.userId,
      brokerageId,
      requestId: 'seed:crm',
    });
    if ((ctx.role === 'agent' && !ctx.agentId) || (ctx.role === 'producer' && !ctx.producerId)) {
      continue;
    }
    const db = getTenantPrisma(ctx);
    const clients = await db.client.findMany({
      where: {
        status: 'ACTIVE',
        ...(ctx.role === 'agent' ? { producer: { parentId: ctx.agentId! } } : {}),
        ...(ctx.role === 'producer' ? { producerId: ctx.producerId! } : {}),
      },
      select: { id: true, name: true, producerId: true },
      orderBy: { createdAt: 'asc' },
      take: 60,
    });
    actors.push({ ctx, clients });
  }
  return actors;
}

function pick<T>(faker: Faker, list: readonly T[]): T {
  return faker.helpers.arrayElement(list as T[]);
}

async function addActivities(faker: Faker, ctx: RequestContext, dealId: string, today: string) {
  const count = faker.number.int({ min: 1, max: 4 });
  let created = 0;
  for (let i = 0; i < count; i += 1) {
    const type = pick(faker, ['NOTE', 'CALL', 'EMAIL', 'MEETING', 'TASK'] as const);
    const isTask = type === 'TASK' || (type === 'MEETING' && faker.datatype.boolean());
    // Tarefas: umas atrasadas, outras para os próximos dias (horário comercial, -03:00).
    const due = isTask
      ? `${addDays(today, faker.number.int({ min: -10, max: 14 }))}T${String(
          faker.number.int({ min: 9, max: 17 }),
        ).padStart(2, '0')}:00:00-03:00`
      : undefined;
    const activity = await crm.createActivity(
      ctx,
      dealId,
      activityCreateBodySchema.parse({
        type,
        content: pick(faker, ACTIVITY_TEXT[type]),
        dueAt: due,
      }),
    );
    if (isTask && faker.number.float() < 0.4) {
      await crm.updateActivity(
        ctx,
        activity.id,
        activityUpdateBodySchema.parse({ completed: true }),
      );
    }
    created += 1;
  }
  return created;
}

export async function seedCrm(
  ctx: RequestContext,
  faker: Faker,
): Promise<{ deals: number; won: number; lost: number; activities: number }> {
  const db = getTenantPrisma(ctx);
  const today = todayInSaoPaulo();
  const actors = await loadActors(ctx.brokerageId);
  if (actors.length === 0) return { deals: 0, won: 0, lost: 0, activities: 0 };

  const [stages, lines, insurers] = await Promise.all([
    db.pipelineStage.findMany({ orderBy: { position: 'asc' }, select: { id: true, kind: true } }),
    db.insuranceLine.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true } }),
    db.insurer.findMany({ where: { status: 'ACTIVE' }, select: { id: true } }),
  ]);

  let deals = 0;
  let won = 0;
  let lost = 0;
  let activities = 0;
  const counts = dealsPerStage(stages);
  for (const [stageIndex, stage] of stages.entries()) {
    const count = counts[stageIndex]!;
    for (let i = 0; i < count; i += 1) {
      const actor = pick(faker, actors);
      const line = pick(faker, lines);
      const client =
        actor.clients.length > 0 && faker.number.float() < 0.65 ? pick(faker, actor.clients) : null;
      const leadName = client ? undefined : faker.person.fullName();
      const deal = await crm.createDeal(
        actor.ctx,
        dealCreateBodySchema.parse({
          title: `${line.name} — ${client?.name ?? leadName}`,
          clientId: client?.id,
          leadName,
          leadEmail: client ? undefined : faker.internet.email({ provider: 'example.com' }),
          leadPhone: client ? undefined : faker.string.numeric(11),
          lineId: line.id,
          insurerId: faker.datatype.boolean() ? pick(faker, insurers).id : undefined,
          expectedPremium: faker.number
            .float({ min: 600, max: 18_000, fractionDigits: 2 })
            .toFixed(2),
          expectedCloseDate: addDays(today, faker.number.int({ min: -20, max: 75 })),
          notes: faker.datatype.boolean() ? pick(faker, ACTIVITY_TEXT.NOTE) : undefined,
        }),
      );
      deals += 1;
      activities += await addActivities(faker, actor.ctx, deal.id, today);

      // A negociação nasce na primeira etapa aberta; as demais chegam pelo "mover" (fim da coluna).
      if (stage.id !== deal.stageId) {
        const last = await db.deal.findFirst({
          where: { stageId: stage.id },
          orderBy: [{ position: 'desc' }, { id: 'desc' }],
          select: { id: true },
        });
        await crm.moveDeal(
          actor.ctx,
          deal.id,
          dealMoveBodySchema.parse({
            stageId: stage.id,
            previousDealId: last?.id ?? null,
            lostReason: stage.kind === 'LOST' ? pick(faker, LOST_REASONS) : undefined,
          }),
        );
      }
      if (stage.kind === 'WON') won += 1;
      if (stage.kind === 'LOST') lost += 1;
    }
  }
  return { deals, won, lost, activities };
}
