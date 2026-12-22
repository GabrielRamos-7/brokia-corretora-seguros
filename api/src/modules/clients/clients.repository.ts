// Queries de clientes (PRD, seção 8.3). Recebe o cliente com tenant (ou a transação dele) e o
// escopo de carteira; o tenant é aplicado pela extensão, o escopo aqui.
import type { Prisma } from '../../generated/prisma/client.js';
import { NONE_WHERE, type PortfolioScope } from '../../shared/auth/portfolio-scope.js';
import type { TenantClient } from '../../shared/db/tenant-prisma.js';
import type { Sort } from '../../shared/http/pagination.js';

/** Escopo de carteira em clientes (PRD, seção 5.4.4). Reusado por itens cobertos. */
export function clientScopeWhere(scope: PortfolioScope): Prisma.ClientWhereInput {
  switch (scope.kind) {
    case 'all':
      return {};
    case 'agent':
      return { producer: { parentId: scope.agentId } };
    case 'producer':
      return { producerId: scope.producerId };
    case 'none':
      return NONE_WHERE;
  }
}

const partnerRef = { select: { id: true, name: true } } as const;

export const clientListSelect = {
  id: true,
  type: true,
  name: true,
  tradeName: true,
  document: true,
  email: true,
  phone: true,
  mobile: true,
  city: true,
  state: true,
  status: true,
  producerId: true,
  producer: partnerRef,
  createdAt: true,
} as const satisfies Prisma.ClientSelect;

export const clientDetailSelect = {
  ...clientListSelect,
  birthDate: true,
  occupation: true,
  stateRegistration: true,
  zipCode: true,
  street: true,
  number: true,
  complement: true,
  district: true,
  notes: true,
  updatedAt: true,
  producer: { select: { id: true, name: true, parent: partnerRef } },
  _count: {
    select: {
      coveredItems: true,
      // Propostas e anexos têm exclusão lógica: os excluídos não contam.
      proposals: { where: { deletedAt: null } },
      policies: true,
      claims: true,
      deals: true,
      attachments: { where: { deletedAt: null } },
    },
  },
} as const satisfies Prisma.ClientSelect;

export type ClientListRow = Prisma.ClientGetPayload<{ select: typeof clientListSelect }>;
export type ClientDetailRow = Prisma.ClientGetPayload<{ select: typeof clientDetailSelect }>;

export interface ClientListFilter {
  q?: string;
  type?: 'INDIVIDUAL' | 'COMPANY';
  status?: 'ACTIVE' | 'INACTIVE';
  producerId?: string;
}

function searchWhere(q: string): Prisma.ClientWhereInput {
  const digits = q.replace(/[\s./-]/g, '').toUpperCase();
  return {
    OR: [
      { name: { contains: q, mode: 'insensitive' } },
      { tradeName: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
      ...(digits.length >= 3 ? [{ document: { startsWith: digits } }] : []),
    ],
  };
}

export function listClients(
  db: TenantClient,
  scope: PortfolioScope,
  filter: ClientListFilter,
  sort: Sort<'createdAt' | 'name'>,
  page: { skip: number; take: number },
) {
  const where: Prisma.ClientWhereInput = {
    AND: [
      clientScopeWhere(scope),
      filter.type ? { type: filter.type } : {},
      filter.status ? { status: filter.status } : {},
      filter.producerId ? { producerId: filter.producerId } : {},
      filter.q ? searchWhere(filter.q) : {},
    ],
  };
  return Promise.all([
    db.client.findMany({
      where,
      select: clientListSelect,
      orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
      ...page,
    }),
    db.client.count({ where }),
  ]);
}

export function findClient(db: TenantClient, id: string, scope: PortfolioScope) {
  return db.client.findFirst({
    where: { AND: [{ id }, clientScopeWhere(scope)] },
    select: clientDetailSelect,
  });
}

/** Cliente no escopo, só com o que outras regras precisam (itens cobertos, propostas). */
export function findClientRef(db: TenantClient, id: string, scope: PortfolioScope) {
  return db.client.findFirst({
    where: { AND: [{ id }, clientScopeWhere(scope)] },
    select: { id: true, name: true, document: true, status: true, producerId: true },
  });
}

export function findByDocument(db: TenantClient, document: string) {
  return db.client.findFirst({ where: { document }, select: { id: true } });
}

/** Produtor candidato a responsável pelo cliente. */
export function findProducer(db: TenantClient, id: string) {
  return db.partner.findFirst({
    where: { id, kind: 'PRODUCER' },
    select: { id: true, status: true, parentId: true },
  });
}

export function findAiSummary(db: TenantClient, clientId: string) {
  return db.aiSummary.findFirst({
    where: { entityType: 'CLIENT', entityId: clientId },
    select: { status: true, content: true, error: true, requestedAt: true, generatedAt: true },
  });
}

export function createClient(
  db: TenantClient,
  data: Omit<Prisma.ClientUncheckedCreateInput, 'brokerageId'>,
) {
  return db.client.create({
    data: data as Prisma.ClientUncheckedCreateInput,
    select: { id: true },
  });
}

export function updateClient(
  db: TenantClient,
  id: string,
  data: Prisma.ClientUncheckedUpdateInput,
) {
  return db.client.update({ where: { id }, data, select: { id: true } });
}

export function deleteAiSummary(db: TenantClient, clientId: string) {
  return db.aiSummary.deleteMany({ where: { entityType: 'CLIENT', entityId: clientId } });
}

export function deleteClient(db: TenantClient, id: string) {
  return db.client.delete({ where: { id } });
}
