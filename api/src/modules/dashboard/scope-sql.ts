// Escopo de carteira (PRD, seção 5.4.4) em fragmentos `Prisma.sql`, para o SQL bruto de
// `dashboard.repository.ts` e `reports.repository.ts` (únicos arquivos com SQL bruto, seção 5.4.3).
// Mesmas regras dos `*ScopeWhere` dos repositórios Prisma. Os aliases são constantes do código,
// nunca entrada do usuário; os ids vão sempre como parâmetro.
import { Prisma } from '../../generated/prisma/client.js';
import type { PortfolioScope } from '../../shared/auth/portfolio-scope.js';

const alias = (name: string) => Prisma.raw(name);

/** Produtores filhos do agente (mesma corretora). */
function agentProducersSql(brokerageId: string, agentId: string): Prisma.Sql {
  return Prisma.sql`(SELECT pa.id FROM partners pa WHERE pa.brokerage_id = ${brokerageId} AND pa.parent_id = ${agentId})`;
}

/** Apólices e propostas: agente = as dele ou dos produtores dele; produtor = as próprias. */
export function policyScopeSql(scope: PortfolioScope, brokerageId: string, a = 'p'): Prisma.Sql {
  switch (scope.kind) {
    case 'all':
      return Prisma.sql`TRUE`;
    case 'agent':
      return Prisma.sql`(${alias(a)}.agent_id = ${scope.agentId} OR ${alias(a)}.producer_id IN ${agentProducersSql(brokerageId, scope.agentId)})`;
    case 'producer':
      return Prisma.sql`${alias(a)}.producer_id = ${scope.producerId}`;
    case 'none':
      return Prisma.sql`FALSE`;
  }
}

/** Clientes: pelo produtor responsável (cliente sem produtor só no escopo "toda a corretora"). */
export function clientScopeSql(scope: PortfolioScope, brokerageId: string, a = 'c'): Prisma.Sql {
  switch (scope.kind) {
    case 'all':
      return Prisma.sql`TRUE`;
    case 'agent':
      return Prisma.sql`${alias(a)}.producer_id IN ${agentProducersSql(brokerageId, scope.agentId)}`;
    case 'producer':
      return Prisma.sql`${alias(a)}.producer_id = ${scope.producerId}`;
    case 'none':
      return Prisma.sql`FALSE`;
  }
}

/** Negociações: como apólices; o produtor também vê aquelas em que é o responsável. */
export function dealScopeSql(
  scope: PortfolioScope,
  brokerageId: string,
  userId: string | null,
  a = 'd',
): Prisma.Sql {
  if (scope.kind === 'producer') {
    return userId
      ? Prisma.sql`(${alias(a)}.producer_id = ${scope.producerId} OR ${alias(a)}.owner_user_id = ${userId})`
      : Prisma.sql`${alias(a)}.producer_id = ${scope.producerId}`;
  }
  return policyScopeSql(scope, brokerageId, a);
}

/** Repasses: agente e produtor só os em que são o beneficiário. */
export function splitScopeSql(scope: PortfolioScope, a = 's'): Prisma.Sql {
  switch (scope.kind) {
    case 'all':
      return Prisma.sql`TRUE`;
    case 'agent':
      return Prisma.sql`${alias(a)}.partner_id = ${scope.agentId}`;
    case 'producer':
      return Prisma.sql`${alias(a)}.partner_id = ${scope.producerId}`;
    case 'none':
      return Prisma.sql`FALSE`;
  }
}

/** Timestamp gravado em UTC → data no fuso de São Paulo. */
export function spDateSql(column: string): Prisma.Sql {
  return Prisma.sql`((${alias(column)} AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date`;
}

/** Soma do `premium_delta` dos endossos emitidos por apólice (para o prêmio vigente). */
export function issuedDeltaSql(brokerageId: string): Prisma.Sql {
  return Prisma.sql`(SELECT en.policy_id, SUM(en.premium_delta) AS delta FROM endorsements en WHERE en.brokerage_id = ${brokerageId} AND en.status = 'ISSUED' GROUP BY en.policy_id)`;
}

/** Junta condições com AND (lista vazia = TRUE). */
export function andSql(conditions: Prisma.Sql[]): Prisma.Sql {
  return conditions.length === 0
    ? Prisma.sql`TRUE`
    : Prisma.join(
        conditions.map((condition) => Prisma.sql`(${condition})`),
        ' AND ',
      );
}
