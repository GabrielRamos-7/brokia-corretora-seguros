// Queries de corretora e cadastro. Brokerage, User, Account e Member não têm tenant: todo
// acesso usa o cliente base (ou a transação dele) com filtro explícito.
import type { Prisma } from '../../generated/prisma/client.js';
import type { BasePrisma } from '../../shared/db/base-prisma.js';

type Db = BasePrisma | Prisma.TransactionClient;

export const brokerageSelect = {
  id: true,
  name: true,
  slug: true,
  legalName: true,
  cnpj: true,
  susepCode: true,
  email: true,
  phone: true,
  zipCode: true,
  street: true,
  number: true,
  complement: true,
  district: true,
  city: true,
  state: true,
  plan: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.BrokerageSelect;

export type BrokerageRow = Prisma.BrokerageGetPayload<{ select: typeof brokerageSelect }>;

export function findBrokerage(db: Db, brokerageId: string) {
  return db.brokerage.findUnique({ where: { id: brokerageId }, select: brokerageSelect });
}

export function updateBrokerage(db: Db, brokerageId: string, data: Prisma.BrokerageUpdateInput) {
  return db.brokerage.update({ where: { id: brokerageId }, data, select: brokerageSelect });
}

export async function emailInUse(db: Db, email: string): Promise<boolean> {
  return (await db.user.count({ where: { email } })) > 0;
}

export async function cnpjInUse(db: Db, cnpj: string): Promise<boolean> {
  return (await db.brokerage.count({ where: { cnpj } })) > 0;
}
