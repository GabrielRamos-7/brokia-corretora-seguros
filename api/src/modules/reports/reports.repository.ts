// Consultas dos relatórios (PRD, seções 8.12.4 e 8.16). Um dos dois arquivos com SQL bruto (seção
// 5.4.3): toda tabela da consulta filtra `brokerage_id = ${brokerageId}` explicitamente e o escopo de
// carteira é aplicado em SQL (scope-sql.ts). Linhas saem com as chaves das colunas da definição;
// dinheiro e percentual como texto, datas como AAAA-MM-DD e enums pelo código.
import {
  CLAIM_STATUS_LABELS,
  RENEWAL_STATUS_LABELS,
  type ReportColumn,
  type ReportFiltersByType,
  type ReportRow,
  type ReportSummaryItem,
  type ReportTotals,
  type ReportType,
} from '@brokia/shared';
import { Prisma } from '../../generated/prisma/client.js';
import type { PortfolioScope } from '../../shared/auth/portfolio-scope.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import { D, toApi } from '../../shared/money/money.js';
import {
  andSql,
  issuedDeltaSql,
  policyScopeSql,
  spDateSql,
  splitScopeSql,
} from '../dashboard/scope-sql.js';

export interface ReportSqlContext {
  brokerageId: string;
  scope: PortfolioScope;
}

// SQL bruto com tenant explícito: basePrisma + `brokerage_id` em todas as tabelas.
function query<T>(sql: Prisma.Sql): Promise<T[]> {
  return basePrisma.$queryRaw<T[]>(sql);
}

/** Uma consulta de relatório: FROM/WHERE comum às linhas, à contagem e aos totais. */
interface ReportQuery {
  from: Prisma.Sql;
  select: Prisma.Sql;
  orderBy: Prisma.Sql;
  totals: () => Promise<ReportTotals>;
}

const eq = (column: string, value: string | undefined) =>
  value === undefined ? null : Prisma.sql`${Prisma.raw(column)} = ${value}`;
const gte = (column: string, value: string | undefined) =>
  value === undefined ? null : Prisma.sql`${Prisma.raw(column)} >= ${value}::date`;
const lte = (column: string, value: string | undefined) =>
  value === undefined ? null : Prisma.sql`${Prisma.raw(column)} <= ${value}::date`;
const conditions = (...items: (Prisma.Sql | null)[]) =>
  andSql(items.filter((item): item is Prisma.Sql => item !== null));

const m = (value: string | number | null | undefined) => toApi(value ?? 0);
const col = (key: string, label: string, kind: ReportColumn['kind']): ReportColumn => ({
  key,
  label,
  kind,
});
const item = (
  key: string,
  label: string,
  kind: ReportSummaryItem['kind'],
  value: ReportSummaryItem['value'],
): ReportSummaryItem => ({ key, label, kind, value });

/** Joins de cadastro usados por vários relatórios (sempre com o tenant). */
function policyJoins(b: string): Prisma.Sql {
  return Prisma.sql`
    JOIN clients c ON c.id = p.client_id AND c.brokerage_id = ${b}
    JOIN insurers i ON i.id = p.insurer_id AND i.brokerage_id = ${b}
    JOIN insurance_lines l ON l.id = p.line_id AND l.brokerage_id = ${b}
    LEFT JOIN partners pr ON pr.id = p.producer_id AND pr.brokerage_id = ${b}`;
}

// ---------- Carteira ----------

function portfolio(c: ReportSqlContext, f: ReportFiltersByType['PORTFOLIO']): ReportQuery {
  const b = c.brokerageId;
  const ref = f.referenceDate!;
  const premium = Prisma.sql`(p.net_premium + COALESCE(e.delta, 0))`;
  const from = Prisma.sql`
    FROM policies p
    ${policyJoins(b)}
    LEFT JOIN ${issuedDeltaSql(b)} e ON e.policy_id = p.id
    WHERE p.brokerage_id = ${b}
      AND p.start_date <= ${ref}::date AND p.end_date >= ${ref}::date
      AND (p.status <> 'CANCELLED' OR p.cancellation_date > ${ref}::date)
      AND ${conditions(
        eq('p.insurer_id', f.insurerId),
        eq('p.line_id', f.lineId),
        eq('p.producer_id', f.producerId),
        eq('p.agent_id', f.agentId),
        policyScopeSql(c.scope, b),
      )}`;
  return {
    from,
    select: Prisma.sql`
      p.id AS "id", p.policy_number AS "policyNumber", c.name AS "client", i.name AS "insurer",
      l.name AS "line", pr.name AS "producer",
      to_char(p.start_date, 'YYYY-MM-DD') AS "startDate", to_char(p.end_date, 'YYYY-MM-DD') AS "endDate",
      ${premium}::text AS "currentNetPremium", p.total_premium::text AS "totalPremium"`,
    orderBy: Prisma.sql`p.end_date ASC, p.policy_number ASC, p.id ASC`,
    totals: async () => {
      const [sum] = await query<{ n: number; net: string; total: string }>(Prisma.sql`
        SELECT COUNT(*)::int AS n, COALESCE(SUM(${premium}), 0)::text AS net,
               COALESCE(SUM(p.total_premium), 0)::text AS total ${from}`);
      const byInsurer = await query<{ label: string; policies: number; premium: string }>(
        Prisma.sql`
        SELECT i.name AS label, COUNT(*)::int AS policies, SUM(${premium})::text AS premium ${from}
        GROUP BY i.name ORDER BY SUM(${premium}) DESC, i.name ASC`,
      );
      return {
        summary: [
          item('policies', 'Apólices vigentes', 'int', sum!.n),
          item('currentNetPremium', 'Prêmio líquido vigente', 'money', m(sum!.net)),
          item('totalPremium', 'Prêmio total', 'money', m(sum!.total)),
        ],
        breakdowns: [
          {
            key: 'byInsurer',
            label: 'Por seguradora',
            columns: [
              col('label', 'Seguradora', 'text'),
              col('policies', 'Apólices', 'int'),
              col('premium', 'Prêmio líquido vigente', 'money'),
            ],
            rows: byInsurer.map((r) => ({ ...r, premium: m(r.premium) })),
          },
        ],
      };
    },
  };
}

// ---------- Produção ----------

function production(c: ReportSqlContext, f: ReportFiltersByType['PRODUCTION']): ReportQuery {
  const b = c.brokerageId;
  const from = Prisma.sql`
    FROM policies p
    ${policyJoins(b)}
    WHERE p.brokerage_id = ${b}
      AND p.issue_date BETWEEN ${f.from!}::date AND ${f.to!}::date
      AND ${conditions(
        eq('p.insurer_id', f.insurerId),
        eq('p.line_id', f.lineId),
        eq('p.producer_id', f.producerId),
        policyScopeSql(c.scope, b),
      )}`;
  const group = async (labelSql: Prisma.Sql, groupSql: Prisma.Sql, orderSql: Prisma.Sql) =>
    (
      await query<{ label: string; policies: number; premium: string }>(Prisma.sql`
        SELECT ${labelSql} AS label, COUNT(*)::int AS policies,
               SUM(p.net_premium)::text AS premium ${from}
        GROUP BY ${groupSql} ORDER BY ${orderSql}`)
    ).map((r) => ({ ...r, premium: m(r.premium) }));
  const groupColumns = (label: string) => [
    col('label', label, 'text'),
    col('policies', 'Apólices', 'int'),
    col('premium', 'Prêmio líquido', 'money'),
  ];
  return {
    from,
    select: Prisma.sql`
      p.id AS "id", to_char(p.issue_date, 'YYYY-MM-DD') AS "issueDate",
      p.policy_number AS "policyNumber", c.name AS "client", i.name AS "insurer", l.name AS "line",
      pr.name AS "producer", p.net_premium::text AS "netPremium", p.total_premium::text AS "totalPremium"`,
    orderBy: Prisma.sql`p.issue_date ASC, p.policy_number ASC, p.id ASC`,
    totals: async () => {
      const [sum] = await query<{ n: number; net: string; total: string }>(Prisma.sql`
        SELECT COUNT(*)::int AS n, COALESCE(SUM(p.net_premium), 0)::text AS net,
               COALESCE(SUM(p.total_premium), 0)::text AS total ${from}`);
      const [proposals] = await query<{ n: number }>(Prisma.sql`
        SELECT COUNT(*)::int AS n FROM proposals pp
         WHERE pp.brokerage_id = ${b} AND pp.deleted_at IS NULL
           AND ${spDateSql('pp.created_at')} BETWEEN ${f.from!}::date AND ${f.to!}::date
           AND ${conditions(
             eq('pp.insurer_id', f.insurerId),
             eq('pp.line_id', f.lineId),
             eq('pp.producer_id', f.producerId),
             policyScopeSql(c.scope, b, 'pp'),
           )}`);
      const byMonth = await group(
        Prisma.sql`to_char(p.issue_date, 'YYYY-MM')`,
        Prisma.sql`1`,
        Prisma.sql`1`,
      );
      const byInsurer = await group(
        Prisma.sql`i.name`,
        Prisma.sql`i.name`,
        Prisma.sql`SUM(p.net_premium) DESC, i.name ASC`,
      );
      const byProducer = await group(
        Prisma.sql`COALESCE(pr.name, 'Sem produtor')`,
        Prisma.sql`1`,
        Prisma.sql`SUM(p.net_premium) DESC, 1 ASC`,
      );
      return {
        summary: [
          item('policies', 'Apólices emitidas', 'int', sum!.n),
          item('netPremium', 'Prêmio líquido', 'money', m(sum!.net)),
          item('totalPremium', 'Prêmio total', 'money', m(sum!.total)),
          item('proposalsCreated', 'Propostas criadas', 'int', proposals!.n),
        ],
        breakdowns: [
          { key: 'byMonth', label: 'Por mês', columns: groupColumns('Mês'), rows: byMonth },
          {
            key: 'byInsurer',
            label: 'Por seguradora',
            columns: groupColumns('Seguradora'),
            rows: byInsurer,
          },
          {
            key: 'byProducer',
            label: 'Por produtor',
            columns: groupColumns('Produtor'),
            rows: byProducer,
          },
        ],
      };
    },
  };
}

// ---------- Renovações ----------

function renewals(c: ReportSqlContext, f: ReportFiltersByType['RENEWALS']): ReportQuery {
  const b = c.brokerageId;
  const from = Prisma.sql`
    FROM renewals r
    JOIN policies p ON p.id = r.previous_policy_id AND p.brokerage_id = ${b}
    ${policyJoins(b)}
    LEFT JOIN users u ON u.id = r.assigned_to_user_id
    WHERE r.brokerage_id = ${b}
      AND ${conditions(
        gte('r.due_date', f.dueFrom),
        lte('r.due_date', f.dueTo),
        eq('r.status', f.status),
        policyScopeSql(c.scope, b),
      )}`;
  return {
    from,
    select: Prisma.sql`
      r.id AS "id", to_char(r.due_date, 'YYYY-MM-DD') AS "dueDate", p.policy_number AS "policyNumber",
      c.name AS "client", i.name AS "insurer", l.name AS "line", r.status::text AS "status",
      u.name AS "assignedTo"`,
    orderBy: Prisma.sql`r.due_date ASC, p.policy_number ASC, r.id ASC`,
    totals: async () => {
      const byStatus = await query<{ status: string; count: number }>(Prisma.sql`
        SELECT r.status::text AS status, COUNT(*)::int AS count ${from}
        GROUP BY r.status ORDER BY r.status`);
      const total = byStatus.reduce((acc, r) => acc + r.count, 0);
      return {
        summary: [item('renewals', 'Renovações', 'int', total)],
        breakdowns: [
          {
            key: 'byStatus',
            label: 'Por status',
            columns: [col('label', 'Status', 'text'), col('count', 'Renovações', 'int')],
            rows: byStatus.map((r) => ({
              label: RENEWAL_STATUS_LABELS[r.status as keyof typeof RENEWAL_STATUS_LABELS],
              count: r.count,
            })),
          },
        ],
      };
    },
  };
}

// ---------- Sinistros ----------

function claims(c: ReportSqlContext, f: ReportFiltersByType['CLAIMS']): ReportQuery {
  const b = c.brokerageId;
  const from = Prisma.sql`
    FROM claims cl
    JOIN policies p ON p.id = cl.policy_id AND p.brokerage_id = ${b}
    JOIN clients c ON c.id = cl.client_id AND c.brokerage_id = ${b}
    JOIN policy_items pi ON pi.id = cl.policy_item_id AND pi.brokerage_id = ${b}
    JOIN covered_items ci ON ci.id = pi.covered_item_id AND ci.brokerage_id = ${b}
    WHERE cl.brokerage_id = ${b}
      AND ${conditions(
        gte('cl.occurrence_date', f.occurrenceFrom),
        lte('cl.occurrence_date', f.occurrenceTo),
        eq('cl.status', f.status),
        eq('p.insurer_id', f.insurerId),
        policyScopeSql(c.scope, b),
      )}`;
  return {
    from,
    select: Prisma.sql`
      cl.id AS "id", cl.number AS "number", p.policy_number AS "policyNumber", c.name AS "client",
      ci.description AS "item", to_char(cl.occurrence_date, 'YYYY-MM-DD') AS "occurrenceDate",
      to_char(cl.reported_date, 'YYYY-MM-DD') AS "reportedDate", cl.status::text AS "status",
      cl.claimed_amount::text AS "claimedAmount", cl.approved_amount::text AS "approvedAmount",
      cl.paid_amount::text AS "paidAmount"`,
    orderBy: Prisma.sql`cl.occurrence_date ASC, cl.number ASC, cl.id ASC`,
    totals: async () => {
      const byStatus = await query<{
        status: string;
        count: number;
        claimed: string;
        approved: string;
        paid: string;
      }>(Prisma.sql`
        SELECT cl.status::text AS status, COUNT(*)::int AS count,
               COALESCE(SUM(cl.claimed_amount), 0)::text AS claimed,
               COALESCE(SUM(cl.approved_amount), 0)::text AS approved,
               COALESCE(SUM(cl.paid_amount), 0)::text AS paid ${from}
        GROUP BY cl.status ORDER BY cl.status`);
      const sum = (pick: (r: (typeof byStatus)[number]) => string) =>
        m(byStatus.reduce((acc, r) => acc.plus(pick(r)), new D(0)).toString());
      return {
        summary: [
          item(
            'claims',
            'Sinistros',
            'int',
            byStatus.reduce((acc, r) => acc + r.count, 0),
          ),
          item(
            'claimedAmount',
            'Reclamado',
            'money',
            sum((r) => r.claimed),
          ),
          item(
            'approvedAmount',
            'Aprovado',
            'money',
            sum((r) => r.approved),
          ),
          item(
            'paidAmount',
            'Pago',
            'money',
            sum((r) => r.paid),
          ),
        ],
        breakdowns: [
          {
            key: 'byStatus',
            label: 'Por status',
            columns: [
              col('label', 'Status', 'text'),
              col('count', 'Sinistros', 'int'),
              col('claimed', 'Reclamado', 'money'),
              col('paid', 'Pago', 'money'),
            ],
            rows: byStatus.map((r) => ({
              label: CLAIM_STATUS_LABELS[r.status as keyof typeof CLAIM_STATUS_LABELS],
              count: r.count,
              claimed: m(r.claimed),
              paid: m(r.paid),
            })),
          },
        ],
      };
    },
  };
}

// ---------- Comissões ----------

function commissions(c: ReportSqlContext, f: ReportFiltersByType['COMMISSIONS']): ReportQuery {
  const b = c.brokerageId;
  const policyFilters = [
    eq('p.insurer_id', f.insurerId),
    eq('p.line_id', f.lineId),
    eq('p.producer_id', f.producerId),
    eq('p.agent_id', f.agentId),
    policyScopeSql(c.scope, b),
  ];
  const from = Prisma.sql`
    FROM commissions cm
    JOIN policies p ON p.id = cm.policy_id AND p.brokerage_id = ${b}
    ${policyJoins(b)}
    WHERE cm.brokerage_id = ${b}
      AND ${conditions(
        gte('cm.competence_date', f.competenceFrom),
        lte('cm.competence_date', f.competenceTo),
        eq('cm.status', f.status),
        eq('cm.kind', f.kind),
        ...policyFilters,
      )}`;
  const sums = Prisma.sql`
    COALESCE(SUM(cm.amount) FILTER (WHERE cm.kind = 'REGULAR' AND cm.status = 'SETTLED'), 0)::text AS received,
    COALESCE(SUM(cm.amount) FILTER (WHERE cm.kind = 'REGULAR' AND cm.status = 'PENDING'), 0)::text AS receivable,
    COALESCE(SUM(cm.amount) FILTER (WHERE cm.kind = 'REVERSAL' AND cm.status <> 'CANCELLED'), 0)::text AS reversals`;
  type Sums = { received: string; receivable: string; reversals: string };
  const net = (s: Sums) => m(new D(s.received).plus(s.receivable).plus(s.reversals).toString());
  return {
    from,
    select: Prisma.sql`
      cm.id AS "id", to_char(cm.competence_date, 'YYYY-MM-DD') AS "competenceDate",
      p.policy_number AS "policyNumber", c.name AS "client", i.name AS "insurer", l.name AS "line",
      cm.kind::text AS "kind", cm.base_amount::text AS "baseAmount", cm.rate_percent::text AS "ratePercent",
      cm.amount::text AS "amount", cm.status::text AS "status",
      to_char(cm.settled_at, 'YYYY-MM-DD') AS "settledAt"`,
    orderBy: Prisma.sql`cm.competence_date ASC, p.policy_number ASC, cm.id ASC`,
    totals: async () => {
      const [sum] = await query<Sums>(Prisma.sql`SELECT ${sums} ${from}`);
      // C15: parcelas em aberto com vencimento no período, com os filtros de apólice.
      const [expected] = await query<{ value: string }>(Prisma.sql`
        SELECT COALESCE(SUM(ROUND(ins.net_amount * p.commission_rate_percent / 100, 2)), 0)::text AS value
          FROM policy_installments ins
          JOIN policies p ON p.id = ins.policy_id AND p.brokerage_id = ${b}
         WHERE ins.brokerage_id = ${b} AND ins.status IN ('PENDING', 'OVERDUE')
           AND ${conditions(
             gte('ins.due_date', f.competenceFrom),
             lte('ins.due_date', f.competenceTo),
             ...policyFilters,
           )}`);
      const byInsurer = await query<Sums & { label: string }>(Prisma.sql`
        SELECT i.name AS label, ${sums} ${from}
        GROUP BY i.name ORDER BY i.name ASC`);
      return {
        summary: [
          item('received', 'Recebido', 'money', m(sum!.received)),
          item('receivable', 'A receber', 'money', m(sum!.receivable)),
          item('reversals', 'Estornos', 'money', m(sum!.reversals)),
          item('net', 'Líquido', 'money', net(sum!)),
          item('expected', 'Previsto (parcelas em aberto)', 'money', m(expected!.value)),
        ],
        breakdowns: [
          {
            key: 'byInsurer',
            label: 'Por seguradora',
            columns: [
              col('label', 'Seguradora', 'text'),
              col('received', 'Recebido', 'money'),
              col('receivable', 'A receber', 'money'),
              col('reversals', 'Estornos', 'money'),
              col('net', 'Líquido', 'money'),
            ],
            rows: byInsurer.map((r) => ({
              label: r.label,
              received: m(r.received),
              receivable: m(r.receivable),
              reversals: m(r.reversals),
              net: net(r),
            })),
          },
        ],
      };
    },
  };
}

// ---------- Repasses ----------

function splits(c: ReportSqlContext, f: ReportFiltersByType['SPLITS']): ReportQuery {
  const b = c.brokerageId;
  const from = Prisma.sql`
    FROM commission_splits s
    JOIN commissions cm ON cm.id = s.commission_id AND cm.brokerage_id = ${b}
    JOIN partners pa ON pa.id = s.partner_id AND pa.brokerage_id = ${b}
    JOIN policies p ON p.id = cm.policy_id AND p.brokerage_id = ${b}
    WHERE s.brokerage_id = ${b}
      AND ${conditions(
        gte('cm.competence_date', f.from),
        lte('cm.competence_date', f.to),
        eq('s.partner_id', f.partnerId),
        eq('pa.kind', f.partnerKind),
        eq('s.status', f.status),
        splitScopeSql(c.scope),
      )}`;
  // Mesmas regras dos totais da listagem de repasses (commission-splits.service.ts).
  const sums = Prisma.sql`
    COALESCE(SUM(s.amount) FILTER (WHERE s.status = 'PAID'), 0)::text AS paid,
    COALESCE(SUM(s.amount) FILTER (WHERE s.kind = 'REGULAR' AND s.status = 'PENDING' AND cm.status = 'SETTLED'), 0)::text AS payable,
    COALESCE(SUM(s.amount) FILTER (WHERE s.kind = 'REGULAR' AND s.status = 'PENDING' AND cm.status <> 'SETTLED'), 0)::text AS awaiting,
    COALESCE(SUM(s.amount) FILTER (WHERE s.kind = 'REVERSAL' AND s.status = 'PENDING'), 0)::text AS reversals`;
  type Sums = { paid: string; payable: string; awaiting: string; reversals: string };
  const values = (s: Sums) => ({
    paid: m(s.paid),
    payable: m(s.payable),
    awaitingInsurer: m(s.awaiting),
    reversalsToDeduct: m(s.reversals),
    balance: m(new D(s.payable).plus(s.reversals).toString()),
  });
  const moneyColumns: [string, string][] = [
    ['paid', 'Pago'],
    ['payable', 'A pagar'],
    ['awaitingInsurer', 'Aguardando a seguradora'],
    ['reversalsToDeduct', 'Estornos a descontar'],
    ['balance', 'Saldo'],
  ];
  return {
    from,
    select: Prisma.sql`
      s.id AS "id", pa.name AS "beneficiary", pa.kind::text AS "partnerKind",
      p.policy_number AS "policyNumber", to_char(cm.competence_date, 'YYYY-MM-DD') AS "competenceDate",
      s.kind::text AS "kind", s.share_percent::text AS "sharePercent", s.amount::text AS "amount",
      cm.status::text AS "commissionStatus", s.status::text AS "status",
      to_char(s.paid_at, 'YYYY-MM-DD') AS "paidAt"`,
    orderBy: Prisma.sql`pa.name ASC, cm.competence_date ASC, p.policy_number ASC, s.id ASC`,
    totals: async () => {
      const [sum] = await query<Sums>(Prisma.sql`SELECT ${sums} ${from}`);
      const byBeneficiary = await query<Sums & { label: string }>(Prisma.sql`
        SELECT pa.name AS label, ${sums} ${from}
        GROUP BY pa.id, pa.name ORDER BY pa.name ASC`);
      const total = values(sum!);
      return {
        summary: moneyColumns.map(([key, label]) =>
          item(key, label, 'money', total[key as keyof typeof total]),
        ),
        breakdowns: [
          {
            key: 'byBeneficiary',
            label: 'Por beneficiário',
            columns: [
              col('label', 'Beneficiário', 'text'),
              ...moneyColumns.map(([key, label]) => col(key, label, 'money')),
            ],
            rows: byBeneficiary.map((r) => ({ label: r.label, ...values(r) })),
          },
        ],
      };
    },
  };
}

// ---------- Execução ----------

const BUILDERS: {
  [T in ReportType]: (c: ReportSqlContext, f: ReportFiltersByType[T]) => ReportQuery;
} = {
  PORTFOLIO: portfolio,
  PRODUCTION: production,
  RENEWALS: renewals,
  CLAIMS: claims,
  COMMISSIONS: commissions,
  SPLITS: splits,
};

function build<T extends ReportType>(
  type: T,
  c: ReportSqlContext,
  filters: ReportFiltersByType[T],
): ReportQuery {
  return BUILDERS[type](c, filters);
}

export async function countRows<T extends ReportType>(
  type: T,
  c: ReportSqlContext,
  filters: ReportFiltersByType[T],
): Promise<number> {
  const q = build(type, c, filters);
  const [row] = await query<{ n: number }>(Prisma.sql`SELECT COUNT(*)::int AS n ${q.from}`);
  return row!.n;
}

export function findRows<T extends ReportType>(
  type: T,
  c: ReportSqlContext,
  filters: ReportFiltersByType[T],
  page: { offset: number; limit: number },
): Promise<ReportRow[]> {
  const q = build(type, c, filters);
  return query<ReportRow>(Prisma.sql`
    SELECT ${q.select} ${q.from}
    ORDER BY ${q.orderBy}
    LIMIT ${page.limit} OFFSET ${page.offset}`);
}

export function totals<T extends ReportType>(
  type: T,
  c: ReportSqlContext,
  filters: ReportFiltersByType[T],
): Promise<ReportTotals> {
  return build(type, c, filters).totals();
}
