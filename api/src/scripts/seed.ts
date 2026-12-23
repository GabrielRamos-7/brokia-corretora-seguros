// Seed de demonstração (PRD, seção 8.22). Uso: `pnpm db:seed` (desenvolvimento) ou
// `node dist/scripts/seed.js` com ALLOW_PRODUCTION_SEED=true (produção, passo 16.12).
//
// Corretoras, usuários e associações são criados com o cliente base (PLATFORM-SCOPE: seed); todo
// dado de negócio passa pelos SERVIÇOS com o contexto de sistema, para respeitar as regras.
// Etapas: cadastros → propostas e apólices → pós-venda → comissões → CRM → notificações e chat.
import { randomUUID } from 'node:crypto';
import { fakerPT_BR as faker } from '@faker-js/faker';
import {
  clientCreateBodySchema,
  clientUpdateBodySchema,
  COVERED_ITEM_TYPES,
  coveredItemCreateBodySchema,
  insurerCreateBodySchema,
  insurerUpdateBodySchema,
  partnerCreateBodySchema,
  partnerUpdateBodySchema,
  type CoveredItemType,
  type TenantRole,
} from '@brokia/shared';
import { env } from '../core/config/env.js';
import { createLogger } from '../core/logger.js';
import { systemContext } from '../jobs/context.js';
import { createDefaultData } from '../modules/brokerages/default-data.js';
import * as clients from '../modules/clients/clients.service.js';
import * as coveredItems from '../modules/covered-items/covered-items.service.js';
import * as insurers from '../modules/insurers/insurers.service.js';
import * as partners from '../modules/partners/partners.service.js';
import { audit } from '../shared/audit/audit.service.js';
import { createCredentialUser, hashUserPassword } from '../shared/auth/credentials.js';
import type { RequestContext } from '../shared/context/request-context.js';
import { basePrisma } from '../shared/db/base-prisma.js';
import { getTenantPrisma } from '../shared/db/tenant-prisma.js';
import { seedCommissions } from './seed-commissions.js';
import { seedCrm } from './seed-crm.js';
import { seedNotificationsAndChat } from './seed-extras.js';
import { seedPostSale } from './seed-post-sale.js';
import { seedProposalsAndPolicies } from './seed-proposals.js';

const log = createLogger('script');

const SEED = 20261220;
const DEMO_DOMAIN = 'demo.brokia.digital';
const SUPERADMIN_EMAIL = 'superadmin@brokia.digital';

// ---------- Documentos válidos (determinísticos com o faker semeado) ----------

function cpfCheckDigit(digits: number[]): number {
  const factor = digits.length + 1;
  const sum = digits.reduce((acc, d, i) => acc + d * (factor - i), 0);
  const rest = (sum * 10) % 11;
  return rest === 10 ? 0 : rest;
}

function cnpjCheckDigit(base: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = base.length - 1; i >= 0; i -= 1) {
    sum += (base.charCodeAt(i) - 48) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

function cnpjFrom(base: string): string {
  const first = cnpjCheckDigit(base);
  return `${base}${first}${cnpjCheckDigit(base + String(first))}`;
}

const usedDocuments = new Set<string>();

function uniqueDocument(make: () => string): string {
  for (;;) {
    const value = make();
    if (!usedDocuments.has(value)) {
      usedDocuments.add(value);
      return value;
    }
  }
}

function newCpf(): string {
  return uniqueDocument(() => {
    const digits = Array.from({ length: 9 }, () => faker.number.int(9));
    if (new Set(digits).size === 1) digits[0] = (digits[0]! + 1) % 10;
    const first = cpfCheckDigit(digits);
    const second = cpfCheckDigit([...digits, first]);
    return [...digits, first, second].join('');
  });
}

function newCnpj(): string {
  return uniqueDocument(() => cnpjFrom(`${faker.string.numeric(8)}0001`));
}

// ---------- Dados auxiliares ----------

const mobile = () =>
  `${faker.helpers.arrayElement(['11', '21', '31', '41', '51', '61', '71', '81'])}9${faker.string.numeric(8)}`;
const landline = () =>
  `${faker.helpers.arrayElement(['11', '21', '31', '41', '51'])}3${faker.string.numeric(7)}`;

function address() {
  return {
    zipCode: faker.string.numeric(8),
    street: faker.location.street(),
    number: String(faker.number.int({ min: 1, max: 4000 })),
    district: faker.location.county(),
    city: faker.location.city(),
    state: faker.location.state({ abbreviated: true }),
  };
}

function plate(): string {
  const letters = faker.string.alpha({ length: 3, casing: 'upper' });
  return `${letters}${faker.string.numeric(1)}${faker.string.alpha({ length: 1, casing: 'upper' })}${faker.string.numeric(2)}`;
}

const VEHICLES = [
  ['Fiat', 'Argo'],
  ['Fiat', 'Strada'],
  ['Volkswagen', 'Polo'],
  ['Volkswagen', 'T-Cross'],
  ['Chevrolet', 'Onix'],
  ['Chevrolet', 'Tracker'],
  ['Toyota', 'Corolla'],
  ['Hyundai', 'HB20'],
  ['Jeep', 'Compass'],
  ['Renault', 'Kwid'],
  ['Honda', 'HR-V'],
  ['Mercedes-Benz', 'Sprinter'],
] as const;

const INSURERS = [
  { name: 'Atlântica Seguros', rate: '20.00' },
  { name: 'Horizonte Seguradora', rate: '18.50' },
  { name: 'Aurora Seguros', rate: '15.00' },
  { name: 'Pampa Seguros', rate: '22.00' },
  { name: 'Cerrado Seguradora', rate: '12.00' },
  { name: 'Litoral Seguros', rate: '25.00' },
  { name: 'Serra Azul Seguros', rate: '10.00' },
  { name: 'Vale Verde Seguradora', rate: '16.00', inactive: true },
] as const;

interface DemoBrokerage {
  key: string;
  name: string;
  legalName: string;
  cnpjBase: string;
  city: string;
  state: string;
}

const BROKERAGES: readonly DemoBrokerage[] = [
  {
    key: 'alfa',
    name: 'Alfa Corretora',
    legalName: 'Alfa Corretora de Seguros Ltda.',
    cnpjBase: '112223330001',
    city: 'São Paulo',
    state: 'SP',
  },
  {
    key: 'beta',
    name: 'Beta Seguros',
    legalName: 'Beta Corretora de Seguros S.A.',
    cnpjBase: '223334440001',
    city: 'Belo Horizonte',
    state: 'MG',
  },
  {
    key: 'gama',
    name: 'Gama Proteção',
    legalName: 'Gama Proteção Corretora de Seguros Ltda.',
    cnpjBase: '334445550001',
    city: 'Porto Alegre',
    state: 'RS',
  },
];

/** Usuários por corretora: 1 de cada papel, 2 agentes e 4 produtores. */
const USER_SLOTS: ReadonlyArray<{ slot: string; role: TenantRole }> = [
  { slot: 'owner', role: 'owner' },
  { slot: 'admin', role: 'admin' },
  { slot: 'manager', role: 'manager' },
  { slot: 'staff', role: 'staff' },
  { slot: 'agent1', role: 'agent' },
  { slot: 'agent2', role: 'agent' },
  { slot: 'producer1', role: 'producer' },
  { slot: 'producer2', role: 'producer' },
  { slot: 'producer3', role: 'producer' },
  { slot: 'producer4', role: 'producer' },
];

const emailOf = (brokerageKey: string, slot: string) => `${slot}@${brokerageKey}.${DEMO_DOMAIN}`;

// ---------- Plataforma (cliente base) ----------

/** PLATFORM-SCOPE: seed — corretora, usuários, associações e dados padrão antes de existir tenant. */
async function createBrokerage(demo: DemoBrokerage, passwordHash: string) {
  const brokerageId = randomUUID();
  const users = new Map<string, string>();
  await basePrisma.$transaction(
    async (tx) => {
      await tx.brokerage.create({
        data: {
          id: brokerageId,
          name: demo.name,
          slug: `${demo.key}-demo`,
          legalName: demo.legalName,
          cnpj: cnpjFrom(demo.cnpjBase),
          email: `contato@${demo.key}.${DEMO_DOMAIN}`,
          phone: landline(),
          city: demo.city,
          state: demo.state,
          plan: 'FREE',
          status: 'ACTIVE',
        },
      });
      for (const { slot, role } of USER_SLOTS) {
        const user = await createCredentialUser(tx, {
          name: faker.person.fullName(),
          email: emailOf(demo.key, slot),
          passwordHash,
          emailVerified: true,
        });
        await tx.member.create({
          data: { id: randomUUID(), brokerageId, userId: user.id, role },
        });
        users.set(slot, user.id);
      }
      await createDefaultData(tx, brokerageId);
      await audit.recordPlatform(tx, {
        action: 'brokerage.seed',
        entityType: 'brokerage',
        entityId: brokerageId,
        actorType: 'system',
        actorUserId: null,
        brokerageId,
        after: { name: demo.name, legalName: demo.legalName },
      });
    },
    { timeout: 30_000 },
  );
  return { brokerageId, users };
}

/** PLATFORM-SCOPE: seed — superadmin da plataforma (sem corretora). */
async function ensureSuperadmin(passwordHash: string) {
  const existing = await basePrisma.user.findUnique({ where: { email: SUPERADMIN_EMAIL } });
  if (existing) return false;
  await basePrisma.$transaction(async (tx) => {
    await createCredentialUser(tx, {
      name: 'Superadmin Brokia',
      email: SUPERADMIN_EMAIL,
      passwordHash,
      emailVerified: true,
      role: 'admin',
    });
  });
  return true;
}

// ---------- Cadastros (pelos serviços) ----------

async function seedInsurers(ctx: RequestContext) {
  for (const insurer of INSURERS) {
    const created = await insurers.create(
      ctx,
      insurerCreateBodySchema.parse({
        name: insurer.name,
        legalName: `${insurer.name} S.A.`,
        cnpj: newCnpj(),
        susepCode: faker.string.numeric(5),
        email: `atendimento@${insurer.name
          .split(' ')[0]!
          .toLowerCase()
          .normalize('NFD')
          .replace(/[^a-z]/g, '')}.com.br`,
        phone: landline(),
        defaultCommissionRatePercent: insurer.rate,
      }),
    );
    if ('inactive' in insurer && insurer.inactive) {
      await insurers.update(ctx, created.id, insurerUpdateBodySchema.parse({ status: 'INACTIVE' }));
    }
  }
}

/**
 * 2 agentes (1 PF com usuário, 1 PJ sem usuário) e 6 produtores (4 com usuário). O usuário
 * `agent2` fica sem cadastro vinculado, para demonstrar o escopo vazio.
 */
async function seedPartners(ctx: RequestContext, users: Map<string, string>) {
  const create = (body: Record<string, unknown>) =>
    partners.create(ctx, partnerCreateBodySchema.parse(body));

  const agentPf = await create({
    kind: 'AGENT',
    type: 'INDIVIDUAL',
    name: faker.person.fullName(),
    document: newCpf(),
    email: faker.internet.email().toLowerCase(),
    phone: mobile(),
    susepCode: faker.string.numeric(6),
    commissionSharePercent: '10.00',
    pixKey: faker.internet.email().toLowerCase(),
  });
  const agentPj = await create({
    kind: 'AGENT',
    type: 'COMPANY',
    name: `${faker.company.name()} Assessoria`,
    document: newCnpj(),
    email: faker.internet.email().toLowerCase(),
    phone: landline(),
    commissionSharePercent: '12.50',
  });

  const producerSpecs = [
    { parentId: agentPf.id, share: '30.00', user: 'producer1' },
    { parentId: agentPf.id, share: '25.00', user: 'producer2' },
    { parentId: agentPj.id, share: '35.00', user: 'producer3' },
    { parentId: null, share: '40.00', user: 'producer4' },
    { parentId: null, share: '20.00', user: null },
    { parentId: agentPj.id, share: '30.00', user: null },
  ];
  const producerIds: string[] = [];
  for (const spec of producerSpecs) {
    const producer = await create({
      kind: 'PRODUCER',
      name: faker.person.fullName(),
      document: newCpf(),
      email: faker.internet.email().toLowerCase(),
      phone: mobile(),
      parentId: spec.parentId,
      commissionSharePercent: spec.share,
      pixKey: mobile(),
    });
    producerIds.push(producer.id);
    if (spec.user) {
      await partners.update(
        ctx,
        producer.id,
        partnerUpdateBodySchema.parse({ userId: users.get(spec.user) }),
      );
    }
  }
  await partners.update(
    ctx,
    agentPf.id,
    partnerUpdateBodySchema.parse({ userId: users.get('agent1') }),
  );
  return producerIds;
}

/** CPFs repetidos nas três corretoras: o mesmo documento é permitido em corretoras diferentes. */
const SHARED_CPFS: string[] = [];

async function seedClients(ctx: RequestContext, producerIds: string[]) {
  const created: Array<{
    id: string;
    type: 'INDIVIDUAL' | 'COMPANY';
    name: string;
    document: string;
  }> = [];
  for (let i = 0; i < 120; i += 1) {
    const isIndividual = i % 10 < 7; // 70% PF
    const document = isIndividual
      ? i < 5 && SHARED_CPFS[i]
        ? SHARED_CPFS[i]!
        : newCpf()
      : newCnpj();
    if (isIndividual && i < 5 && !SHARED_CPFS[i]) SHARED_CPFS[i] = document;

    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();
    const company = faker.company.name();
    const body = clientCreateBodySchema.parse({
      type: isIndividual ? 'INDIVIDUAL' : 'COMPANY',
      name: isIndividual ? `${firstName} ${lastName}` : `${company} Ltda.`,
      document,
      tradeName: isIndividual ? undefined : company,
      email: faker.internet.email({ firstName, lastName }).toLowerCase(),
      phone: faker.datatype.boolean() ? landline() : undefined,
      mobile: mobile(),
      birthDate: isIndividual
        ? faker.date.birthdate({ mode: 'age', min: 18, max: 80 }).toISOString().slice(0, 10)
        : undefined,
      occupation: isIndividual ? faker.person.jobTitle().slice(0, 100) : undefined,
      stateRegistration: isIndividual ? undefined : faker.string.numeric(12),
      ...address(),
      producerId: faker.number.float() < 0.75 ? faker.helpers.arrayElement(producerIds) : null,
    });
    const client = await clients.create(ctx, body);
    if (i % 25 === 24)
      await clients.update(ctx, client.id, clientUpdateBodySchema.parse({ status: 'INACTIVE' }));
    created.push({
      id: client.id,
      type: client.type,
      name: client.name,
      document: client.document,
    });
  }
  return created;
}

function vehicleItem(clientId: string) {
  const [brand, model] = faker.helpers.arrayElement(VEHICLES);
  const year = faker.number.int({ min: 2012, max: 2026 });
  const plateValue = plate();
  return {
    clientId,
    type: 'VEHICLE' as const,
    description: `${brand} ${model} ${year} — ${plateValue}`,
    details: {
      plate: plateValue,
      brand,
      model,
      manufactureYear: year,
      modelYear: Math.min(year + faker.number.int(1), 2027),
      usage: faker.helpers.arrayElement(['PERSONAL', 'PERSONAL', 'COMMERCIAL', 'APP_DRIVER']),
    },
  };
}

function itemFor(
  type: CoveredItemType,
  client: { id: string; type: string; name: string; document: string },
) {
  switch (type) {
    case 'VEHICLE':
      return vehicleItem(client.id);
    case 'PROPERTY': {
      const a = address();
      return {
        clientId: client.id,
        type,
        description: `${a.street}, ${a.number} — ${a.city}/${a.state}`,
        details: {
          ...a,
          propertyType: faker.helpers.arrayElement([
            'HOUSE',
            'APARTMENT',
            'COMMERCIAL',
            'WAREHOUSE',
          ]),
          occupancy: faker.helpers.arrayElement(['OWNER', 'TENANT']),
        },
      };
    }
    case 'LIFE': {
      const insured =
        client.type === 'INDIVIDUAL'
          ? { name: client.name, document: client.document }
          : { name: faker.person.fullName(), document: newCpf() };
      return {
        clientId: client.id,
        type,
        description: `Vida — ${insured.name}`,
        details: { insuredName: insured.name, insuredDocument: insured.document },
      };
    }
    case 'TRAVEL': {
      const destination = faker.helpers.arrayElement([
        'Lisboa',
        'Orlando',
        'Buenos Aires',
        'Paris',
        'Santiago',
        'Tóquio',
      ]);
      const departure = faker.date.soon({ days: 180 }).toISOString().slice(0, 10);
      return {
        clientId: client.id,
        type,
        description: `Viagem para ${destination}`,
        details: {
          destination,
          departureDate: departure,
          returnDate: new Date(
            Date.parse(departure) + faker.number.int({ min: 5, max: 20 }) * 86_400_000,
          )
            .toISOString()
            .slice(0, 10),
          travelersCount: faker.number.int({ min: 1, max: 5 }),
        },
      };
    }
    case 'EQUIPMENT': {
      const description = faker.helpers.arrayElement([
        'Notebook',
        'Câmera fotográfica',
        'Gerador',
        'Trator',
        'Servidor',
      ]);
      return {
        clientId: client.id,
        type,
        description,
        details: {
          description,
          brand: faker.company.name().split(' ')[0],
          serialNumber: faker.string.alphanumeric({ length: 10, casing: 'upper' }),
          estimatedValue: `${faker.number.int({ min: 3000, max: 250000 })}.00`,
        },
      };
    }
    case 'CARGO': {
      const description = faker.helpers.arrayElement([
        'Eletrônicos',
        'Grãos',
        'Medicamentos',
        'Peças automotivas',
      ]);
      return {
        clientId: client.id,
        type,
        description: `Carga — ${description}`,
        details: {
          description,
          origin: faker.location.city(),
          destination: faker.location.city(),
          estimatedValue: `${faker.number.int({ min: 20000, max: 900000 })}.00`,
        },
      };
    }
    case 'LIABILITY': {
      const activity = faker.helpers.arrayElement([
        'Restaurante',
        'Clínica',
        'Construtora',
        'Escola',
      ]);
      return {
        clientId: client.id,
        type,
        description: `RC — ${activity}`,
        details: { description: `Responsabilidade civil de ${activity.toLowerCase()}`, activity },
      };
    }
    case 'OTHER':
      return {
        clientId: client.id,
        type,
        description: 'Bem diverso',
        details: { description: faker.commerce.productName() },
      };
  }
}

/** 200 itens de todos os tipos, incluindo uma frota de 8 veículos de um cliente PJ. */
async function seedCoveredItems(
  ctx: RequestContext,
  clientList: Array<{ id: string; type: 'INDIVIDUAL' | 'COMPANY'; name: string; document: string }>,
) {
  const create = (body: Record<string, unknown>) =>
    coveredItems.create(ctx, coveredItemCreateBodySchema.parse(body));

  const fleetOwner = clientList.find((c) => c.type === 'COMPANY')!;
  for (let i = 0; i < 8; i += 1) await create(vehicleItem(fleetOwner.id));

  const weighted: CoveredItemType[] = [
    ...Array<CoveredItemType>(40).fill('VEHICLE'),
    ...Array<CoveredItemType>(20).fill('PROPERTY'),
    ...Array<CoveredItemType>(12).fill('LIFE'),
    ...Array<CoveredItemType>(8).fill('TRAVEL'),
    ...Array<CoveredItemType>(8).fill('EQUIPMENT'),
    ...Array<CoveredItemType>(4).fill('CARGO'),
    ...Array<CoveredItemType>(4).fill('LIABILITY'),
    ...Array<CoveredItemType>(4).fill('OTHER'),
  ];
  // Garante ao menos um item de cada tipo; o resto segue a distribuição acima.
  const types = [...COVERED_ITEM_TYPES];
  while (types.length < 192) types.push(faker.helpers.arrayElement(weighted));
  for (const type of types) await create(itemFor(type, faker.helpers.arrayElement(clientList)));
}

// ---------- Propostas e apólices (Sprint 9) ----------

/** Faker semeado por corretora: a etapa dá o mesmo resultado no seed completo e no incremental. */
async function seedProposalStage(ctx: RequestContext, index: number) {
  faker.seed(SEED + 900 + index);
  return seedProposalsAndPolicies(ctx, faker);
}

/** A etapa já rodou? Propostas do seed são criadas pelo contexto de sistema (`createdById` nulo). */
async function hasSeededProposals(ctx: RequestContext): Promise<boolean> {
  return (await getTenantPrisma(ctx).proposal.count({ where: { createdById: null } })) > 0;
}

// ---------- Renovações, endossos e sinistros (Sprint 11) ----------

async function seedPostSaleStage(ctx: RequestContext, index: number) {
  faker.seed(SEED + 1100 + index);
  return seedPostSale(ctx, faker);
}

/** A etapa já rodou? Sinistros do seed são abertos pelo contexto de sistema (`createdById` nulo). */
async function hasSeededPostSale(ctx: RequestContext): Promise<boolean> {
  return (await getTenantPrisma(ctx).claim.count({ where: { createdById: null } })) > 0;
}

// ---------- Comissões e repasses (Sprint 13) ----------

async function seedCommissionStage(ctx: RequestContext, index: number) {
  faker.seed(SEED + 1300 + index);
  return seedCommissions(ctx, faker);
}

/** A etapa já rodou? Ela liquida comissões; antes dela nenhuma comissão está liquidada. */
async function hasSeededCommissions(ctx: RequestContext): Promise<boolean> {
  return (await getTenantPrisma(ctx).commission.count({ where: { status: 'SETTLED' } })) > 0;
}

// ---------- CRM (Sprint 15) ----------

async function seedCrmStage(ctx: RequestContext, index: number) {
  faker.seed(SEED + 1500 + index);
  return seedCrm(ctx, faker);
}

/** A etapa já rodou? Antes dela a corretora de demonstração não tem negociações. */
async function hasSeededCrm(ctx: RequestContext): Promise<boolean> {
  return (await getTenantPrisma(ctx).deal.count()) > 0;
}

// ---------- Notificações e chat (Sprint 21) ----------

async function seedExtrasStage(ctx: RequestContext, index: number) {
  faker.seed(SEED + 2100 + index);
  return seedNotificationsAndChat(ctx, faker);
}

/** A etapa já rodou? Antes dela a corretora de demonstração não tem sessões de chat. */
async function hasSeededExtras(ctx: RequestContext): Promise<boolean> {
  return (await getTenantPrisma(ctx).chatSession.count()) > 0;
}

/**
 * Banco com o seed de uma sprint anterior: aplica só as etapas que faltam em cada corretora de
 * demonstração, sem mexer no que já existe. Devolve quantas corretoras foram completadas.
 */
async function seedMissingStages(): Promise<number> {
  let completed = 0;
  for (const [index, demo] of BROKERAGES.entries()) {
    // PLATFORM-SCOPE: seed — localiza a corretora de demonstração pelo CNPJ fixo
    const brokerage = await basePrisma.brokerage.findUnique({
      where: { cnpj: cnpjFrom(demo.cnpjBase) },
      select: { id: true },
    });
    if (!brokerage) continue;
    const ctx = systemContext(brokerage.id, 'seed');
    let changed = false;
    if (!(await hasSeededProposals(ctx))) {
      const result = await seedProposalStage(ctx, index);
      log.info({ brokerage: demo.name, ...result }, 'propostas e apólices de demonstração criadas');
      changed = true;
    }
    if (!(await hasSeededPostSale(ctx))) {
      const result = await seedPostSaleStage(ctx, index);
      log.info({ brokerage: demo.name, ...result }, 'renovações, endossos e sinistros criados');
      changed = true;
    }
    if (!(await hasSeededCommissions(ctx))) {
      const result = await seedCommissionStage(ctx, index);
      log.info({ brokerage: demo.name, ...result }, 'comissões e repasses criados');
      changed = true;
    }
    if (!(await hasSeededCrm(ctx))) {
      const result = await seedCrmStage(ctx, index);
      log.info({ brokerage: demo.name, ...result }, 'negociações e atividades do CRM criadas');
      changed = true;
    }
    if (!(await hasSeededExtras(ctx))) {
      const result = await seedExtrasStage(ctx, index);
      log.info({ brokerage: demo.name, ...result }, 'notificações e conversas de chat criadas');
      changed = true;
    }
    if (changed) completed += 1;
  }
  return completed;
}

// ---------- Execução ----------

async function main() {
  if (env.isProduction && !env.ALLOW_PRODUCTION_SEED) {
    throw new Error('Seed recusado em produção. Defina ALLOW_PRODUCTION_SEED=true para continuar.');
  }
  const password = env.SEED_USER_PASSWORD;
  if (!password || password.length < 10 || password.length > 128) {
    throw new Error('Defina SEED_USER_PASSWORD (10 a 128 caracteres) para rodar o seed.');
  }

  // PLATFORM-SCOPE: seed — idempotência pela corretora "Alfa Corretora" (CNPJ fixo)
  const alfaCnpj = cnpjFrom(BROKERAGES[0]!.cnpjBase);
  if (await basePrisma.brokerage.findUnique({ where: { cnpj: alfaCnpj }, select: { id: true } })) {
    // Seed de uma sprint anterior: completa só as etapas novas (idempotente).
    const completed = await seedMissingStages();
    log.info(
      completed > 0
        ? `seed completado com as etapas novas em ${completed} corretora(s)`
        : 'seed já aplicado (Alfa Corretora existe); nada foi alterado',
    );
    return;
  }

  faker.seed(SEED);
  const started = Date.now();
  const passwordHash = await hashUserPassword(password);
  const createdSuperadmin = await ensureSuperadmin(passwordHash);

  const summary: string[] = [];
  for (const [index, demo] of BROKERAGES.entries()) {
    const { brokerageId, users } = await createBrokerage(demo, passwordHash);
    const ctx = systemContext(brokerageId, 'seed');
    await seedInsurers(ctx);
    const producerIds = await seedPartners(ctx, users);
    const clientList = await seedClients(ctx, producerIds);
    await seedCoveredItems(ctx, clientList);
    await seedProposalStage(ctx, index);
    await seedPostSaleStage(ctx, index);
    await seedCommissionStage(ctx, index);
    await seedCrmStage(ctx, index);
    await seedExtrasStage(ctx, index);
    log.info({ brokerage: demo.name }, 'corretora de demonstração criada');
    summary.push(
      `${demo.name}: ${USER_SLOTS.map(({ slot }) => emailOf(demo.key, slot)).join(', ')}`,
    );
  }

  console.log(
    '\nSeed concluído em %ds. Usuários (senha = SEED_USER_PASSWORD):',
    Math.round((Date.now() - started) / 1000),
  );
  if (createdSuperadmin) console.log(`  Superadmin: ${SUPERADMIN_EMAIL}`);
  for (const line of summary) console.log(`  ${line}`);
  console.log(
    '  Obs.: agent2 de cada corretora não tem cadastro de agente vinculado (escopo vazio).',
  );
}

main()
  .catch((error: unknown) => {
    log.error({ err: error }, 'falha no seed');
    process.exitCode = 1;
  })
  .finally(() => basePrisma.$disconnect());
