// Leitura de entidades de tenant pelo superadmin (PRD, seção 8.21): allowlist fechada, somente
// leitura, campos de resumo (sem documentos completos, observações ou dados de contato).
// PLATFORM-SCOPE: admin — todas as consultas usam o cliente base, com `brokerageId` opcional.
import {
  CLAIM_STATUSES,
  COMMISSION_STATUSES,
  DEAL_STATUSES,
  ENDORSEMENT_STATUSES,
  POLICY_STATUSES,
  PROPOSAL_STATUSES,
  RECORD_STATUSES,
  RENEWAL_STATUSES,
  type AdminEntity,
  type AdminEntityItem,
} from '@brokia/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import type {
  ClaimStatus,
  CommissionStatus,
  EndorsementStatus,
  PolicyStatus,
  ProposalStatus,
  RecordStatus,
  RenewalStatus,
} from '../../generated/prisma/enums.js';
import { formatDateOnly, timestampRange } from '../../shared/date/date.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import { toApi } from '../../shared/money/money.js';

/** Status aceitos no filtro de cada entidade. */
export const ENTITY_STATUSES: Record<AdminEntity, readonly string[]> = {
  clients: RECORD_STATUSES,
  proposals: PROPOSAL_STATUSES,
  policies: POLICY_STATUSES,
  endorsements: ENDORSEMENT_STATUSES,
  claims: CLAIM_STATUSES,
  renewals: RENEWAL_STATUSES,
  commissions: COMMISSION_STATUSES,
  deals: DEAL_STATUSES,
  agents: RECORD_STATUSES,
  producers: RECORD_STATUSES,
  insurers: RECORD_STATUSES,
};

export interface EntityQuery {
  brokerageId?: string;
  q?: string;
  status?: string;
  from?: string;
  to?: string;
  skip: number;
  take: number;
}

export interface EntityPage {
  rows: AdminEntityItem[];
  total: number;
}

const brokerageSelect = { select: { id: true, name: true } } as const;
const ORDER = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

const text = (q: string) => ({ contains: q, mode: 'insensitive' as const });
const digitsOf = (q: string) => q.replace(/\D/g, '');

/** Filtros comuns a todas as entidades: corretora e período de criação. */
function base(query: EntityQuery) {
  const createdAt = timestampRange(query.from, query.to);
  return {
    ...(query.brokerageId ? { brokerageId: query.brokerageId } : {}),
    ...(createdAt ? { createdAt } : {}),
  };
}

const dateOf = (value: Date | null | undefined) => (value ? formatDateOnly(value) : null);
const moneyOf = (value: Prisma.Decimal | null | undefined) => (value == null ? null : toApi(value));

function item(
  entity: AdminEntity,
  row: { id: string; createdAt: Date; updatedAt: Date; brokerage: { id: string; name: string } },
  fields: Pick<AdminEntityItem, 'reference' | 'description' | 'status' | 'amount' | 'date'>,
): AdminEntityItem {
  return {
    id: row.id,
    entity,
    brokerage: row.brokerage,
    ...fields,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Documento só com o final visível (o superadmin não precisa do CPF/CNPJ inteiro). */
function maskDocument(document: string | null): string | null {
  if (!document) return null;
  return `•••${document.slice(-4)}`;
}

async function clients(query: EntityQuery): Promise<EntityPage> {
  const digits = query.q ? digitsOf(query.q) : '';
  const where: Prisma.ClientWhereInput = {
    ...base(query),
    ...(query.status ? { status: query.status as RecordStatus } : {}),
    ...(query.q
      ? {
          OR: [
            { name: text(query.q) },
            { tradeName: text(query.q) },
            ...(digits.length >= 3 ? [{ document: { startsWith: digits } }] : []),
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    basePrisma.client.findMany({
      where,
      select: {
        id: true,
        name: true,
        type: true,
        document: true,
        status: true,
        city: true,
        state: true,
        createdAt: true,
        updatedAt: true,
        brokerage: brokerageSelect,
      },
      orderBy: ORDER,
      skip: query.skip,
      take: query.take,
    }),
    basePrisma.client.count({ where }),
  ]);
  return {
    total,
    rows: rows.map((r) =>
      item('clients', r, {
        reference: r.name,
        description: [
          r.type === 'INDIVIDUAL' ? 'PF' : 'PJ',
          maskDocument(r.document),
          r.city && r.state ? `${r.city}/${r.state}` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        status: r.status,
        amount: null,
        date: null,
      }),
    ),
  };
}

async function proposals(query: EntityQuery): Promise<EntityPage> {
  const where: Prisma.ProposalWhereInput = {
    ...base(query),
    deletedAt: null,
    ...(query.status ? { status: query.status as ProposalStatus } : {}),
    ...(query.q
      ? {
          OR: [
            { number: text(query.q) },
            { insurerProposalNumber: text(query.q) },
            { client: { name: text(query.q) } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    basePrisma.proposal.findMany({
      where,
      select: {
        id: true,
        number: true,
        status: true,
        startDate: true,
        totalPremium: true,
        createdAt: true,
        updatedAt: true,
        client: { select: { name: true } },
        insurer: { select: { name: true } },
        brokerage: brokerageSelect,
      },
      orderBy: ORDER,
      skip: query.skip,
      take: query.take,
    }),
    basePrisma.proposal.count({ where }),
  ]);
  return {
    total,
    rows: rows.map((r) =>
      item('proposals', r, {
        reference: r.number,
        description: `${r.client.name} · ${r.insurer.name}`,
        status: r.status,
        amount: moneyOf(r.totalPremium),
        date: dateOf(r.startDate),
      }),
    ),
  };
}

async function policies(query: EntityQuery): Promise<EntityPage> {
  const where: Prisma.PolicyWhereInput = {
    ...base(query),
    ...(query.status ? { status: query.status as PolicyStatus } : {}),
    ...(query.q
      ? { OR: [{ policyNumber: text(query.q) }, { client: { name: text(query.q) } }] }
      : {}),
  };
  const [rows, total] = await Promise.all([
    basePrisma.policy.findMany({
      where,
      select: {
        id: true,
        policyNumber: true,
        status: true,
        endDate: true,
        totalPremium: true,
        createdAt: true,
        updatedAt: true,
        client: { select: { name: true } },
        insurer: { select: { name: true } },
        brokerage: brokerageSelect,
      },
      orderBy: ORDER,
      skip: query.skip,
      take: query.take,
    }),
    basePrisma.policy.count({ where }),
  ]);
  return {
    total,
    rows: rows.map((r) =>
      item('policies', r, {
        reference: r.policyNumber,
        description: `${r.client.name} · ${r.insurer.name}`,
        status: r.status,
        amount: moneyOf(r.totalPremium),
        date: dateOf(r.endDate),
      }),
    ),
  };
}

async function endorsements(query: EntityQuery): Promise<EntityPage> {
  const where: Prisma.EndorsementWhereInput = {
    ...base(query),
    ...(query.status ? { status: query.status as EndorsementStatus } : {}),
    ...(query.q
      ? {
          OR: [
            { insurerEndorsementNumber: text(query.q) },
            { policy: { policyNumber: text(query.q) } },
            { policy: { client: { name: text(query.q) } } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    basePrisma.endorsement.findMany({
      where,
      select: {
        id: true,
        number: true,
        type: true,
        status: true,
        effectiveDate: true,
        totalDelta: true,
        createdAt: true,
        updatedAt: true,
        policy: { select: { policyNumber: true, client: { select: { name: true } } } },
        brokerage: brokerageSelect,
      },
      orderBy: ORDER,
      skip: query.skip,
      take: query.take,
    }),
    basePrisma.endorsement.count({ where }),
  ]);
  return {
    total,
    rows: rows.map((r) =>
      item('endorsements', r, {
        reference: `${r.policy.policyNumber} · endosso ${r.number}`,
        description: `${r.type} · ${r.policy.client.name}`,
        status: r.status,
        amount: moneyOf(r.totalDelta),
        date: dateOf(r.effectiveDate),
      }),
    ),
  };
}

async function claims(query: EntityQuery): Promise<EntityPage> {
  const where: Prisma.ClaimWhereInput = {
    ...base(query),
    ...(query.status ? { status: query.status as ClaimStatus } : {}),
    ...(query.q
      ? {
          OR: [
            { number: text(query.q) },
            { insurerClaimNumber: text(query.q) },
            { client: { name: text(query.q) } },
            { policy: { policyNumber: text(query.q) } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    basePrisma.claim.findMany({
      where,
      select: {
        id: true,
        number: true,
        status: true,
        occurrenceDate: true,
        claimedAmount: true,
        createdAt: true,
        updatedAt: true,
        client: { select: { name: true } },
        policy: { select: { policyNumber: true } },
        brokerage: brokerageSelect,
      },
      orderBy: ORDER,
      skip: query.skip,
      take: query.take,
    }),
    basePrisma.claim.count({ where }),
  ]);
  return {
    total,
    rows: rows.map((r) =>
      item('claims', r, {
        reference: r.number,
        description: `${r.client.name} · apólice ${r.policy.policyNumber}`,
        status: r.status,
        amount: moneyOf(r.claimedAmount),
        date: dateOf(r.occurrenceDate),
      }),
    ),
  };
}

async function renewals(query: EntityQuery): Promise<EntityPage> {
  const where: Prisma.RenewalWhereInput = {
    ...base(query),
    ...(query.status ? { status: query.status as RenewalStatus } : {}),
    ...(query.q
      ? {
          OR: [
            { previousPolicy: { policyNumber: text(query.q) } },
            { previousPolicy: { client: { name: text(query.q) } } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    basePrisma.renewal.findMany({
      where,
      select: {
        id: true,
        status: true,
        dueDate: true,
        createdAt: true,
        updatedAt: true,
        previousPolicy: {
          select: { policyNumber: true, totalPremium: true, client: { select: { name: true } } },
        },
        brokerage: brokerageSelect,
      },
      orderBy: ORDER,
      skip: query.skip,
      take: query.take,
    }),
    basePrisma.renewal.count({ where }),
  ]);
  return {
    total,
    rows: rows.map((r) =>
      item('renewals', r, {
        reference: `Renovação da apólice ${r.previousPolicy.policyNumber}`,
        description: r.previousPolicy.client.name,
        status: r.status,
        amount: moneyOf(r.previousPolicy.totalPremium),
        date: dateOf(r.dueDate),
      }),
    ),
  };
}

async function commissions(query: EntityQuery): Promise<EntityPage> {
  const where: Prisma.CommissionWhereInput = {
    ...base(query),
    ...(query.status ? { status: query.status as CommissionStatus } : {}),
    ...(query.q
      ? {
          OR: [
            { policy: { policyNumber: text(query.q) } },
            { policy: { client: { name: text(query.q) } } },
            { settlementReference: text(query.q) },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    basePrisma.commission.findMany({
      where,
      select: {
        id: true,
        kind: true,
        status: true,
        amount: true,
        competenceDate: true,
        createdAt: true,
        updatedAt: true,
        policy: { select: { policyNumber: true, client: { select: { name: true } } } },
        brokerage: brokerageSelect,
      },
      orderBy: ORDER,
      skip: query.skip,
      take: query.take,
    }),
    basePrisma.commission.count({ where }),
  ]);
  return {
    total,
    rows: rows.map((r) =>
      item('commissions', r, {
        reference: `${r.kind} · apólice ${r.policy.policyNumber}`,
        description: r.policy.client.name,
        status: r.status,
        amount: moneyOf(r.amount),
        date: dateOf(r.competenceDate),
      }),
    ),
  };
}

function dealStatusWhere(status: string): Prisma.DealWhereInput {
  if (status === 'WON') return { wonAt: { not: null } };
  if (status === 'LOST') return { lostAt: { not: null } };
  return { wonAt: null, lostAt: null };
}

async function deals(query: EntityQuery): Promise<EntityPage> {
  const where: Prisma.DealWhereInput = {
    ...base(query),
    ...(query.status ? dealStatusWhere(query.status) : {}),
    ...(query.q
      ? {
          OR: [
            { title: text(query.q) },
            { leadName: text(query.q) },
            { client: { name: text(query.q) } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    basePrisma.deal.findMany({
      where,
      select: {
        id: true,
        title: true,
        leadName: true,
        wonAt: true,
        lostAt: true,
        expectedPremium: true,
        expectedCloseDate: true,
        createdAt: true,
        updatedAt: true,
        client: { select: { name: true } },
        stage: { select: { name: true } },
        brokerage: brokerageSelect,
      },
      orderBy: ORDER,
      skip: query.skip,
      take: query.take,
    }),
    basePrisma.deal.count({ where }),
  ]);
  return {
    total,
    rows: rows.map((r) =>
      item('deals', r, {
        reference: r.title,
        description: `${r.client?.name ?? r.leadName ?? 'Sem cliente'} · ${r.stage.name}`,
        status: r.wonAt ? 'WON' : r.lostAt ? 'LOST' : 'OPEN',
        amount: moneyOf(r.expectedPremium),
        date: dateOf(r.expectedCloseDate),
      }),
    ),
  };
}

async function partners(entity: 'agents' | 'producers', query: EntityQuery): Promise<EntityPage> {
  const digits = query.q ? digitsOf(query.q) : '';
  const where: Prisma.PartnerWhereInput = {
    ...base(query),
    kind: entity === 'agents' ? 'AGENT' : 'PRODUCER',
    ...(query.status ? { status: query.status as RecordStatus } : {}),
    ...(query.q
      ? {
          OR: [
            { name: text(query.q) },
            { susepCode: text(query.q) },
            ...(digits.length >= 3 ? [{ document: { startsWith: digits } }] : []),
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    basePrisma.partner.findMany({
      where,
      select: {
        id: true,
        name: true,
        type: true,
        status: true,
        commissionSharePercent: true,
        userId: true,
        createdAt: true,
        updatedAt: true,
        parent: { select: { name: true } },
        brokerage: brokerageSelect,
      },
      orderBy: ORDER,
      skip: query.skip,
      take: query.take,
    }),
    basePrisma.partner.count({ where }),
  ]);
  return {
    total,
    rows: rows.map((r) =>
      item(entity, r, {
        reference: r.name,
        description: [
          r.type === 'INDIVIDUAL' ? 'PF' : 'PJ',
          `repasse ${toApi(r.commissionSharePercent)}%`,
          r.parent ? `agente ${r.parent.name}` : null,
          r.userId ? 'com usuário' : null,
        ]
          .filter(Boolean)
          .join(' · '),
        status: r.status,
        amount: null,
        date: null,
      }),
    ),
  };
}

async function insurers(query: EntityQuery): Promise<EntityPage> {
  const digits = query.q ? digitsOf(query.q) : '';
  const where: Prisma.InsurerWhereInput = {
    ...base(query),
    ...(query.status ? { status: query.status as RecordStatus } : {}),
    ...(query.q
      ? {
          OR: [
            { name: text(query.q) },
            { legalName: text(query.q) },
            { susepCode: text(query.q) },
            ...(digits.length >= 3 ? [{ cnpj: { startsWith: digits } }] : []),
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    basePrisma.insurer.findMany({
      where,
      select: {
        id: true,
        name: true,
        legalName: true,
        status: true,
        defaultCommissionRatePercent: true,
        createdAt: true,
        updatedAt: true,
        brokerage: brokerageSelect,
      },
      orderBy: ORDER,
      skip: query.skip,
      take: query.take,
    }),
    basePrisma.insurer.count({ where }),
  ]);
  return {
    total,
    rows: rows.map((r) =>
      item('insurers', r, {
        reference: r.name,
        description: [
          r.legalName,
          r.defaultCommissionRatePercent
            ? `comissão padrão ${toApi(r.defaultCommissionRatePercent)}%`
            : null,
        ]
          .filter(Boolean)
          .join(' · '),
        status: r.status,
        amount: null,
        date: null,
      }),
    ),
  };
}

export function listEntities(entity: AdminEntity, query: EntityQuery): Promise<EntityPage> {
  switch (entity) {
    case 'clients':
      return clients(query);
    case 'proposals':
      return proposals(query);
    case 'policies':
      return policies(query);
    case 'endorsements':
      return endorsements(query);
    case 'claims':
      return claims(query);
    case 'renewals':
      return renewals(query);
    case 'commissions':
      return commissions(query);
    case 'deals':
      return deals(query);
    case 'agents':
    case 'producers':
      return partners(entity, query);
    case 'insurers':
      return insurers(query);
  }
}
