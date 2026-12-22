// Agregações do dashboard (PRD, seção 8.15). Um dos dois arquivos com SQL bruto (seção 5.4.3): toda
// consulta e subconsulta filtra `brokerage_id = ${brokerageId}` explicitamente e aplica o escopo de
// carteira em SQL. Somas saem como texto ("1234.56") para não perder precisão; datas como AAAA-MM-DD.
import { Prisma } from '../../generated/prisma/client.js';
import type { PortfolioScope } from '../../shared/auth/portfolio-scope.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import {
  clientScopeSql,
  dealScopeSql,
  issuedDeltaSql,
  policyScopeSql,
  spDateSql,
} from './scope-sql.js';

export interface DashboardSqlContext {
  brokerageId: string;
  scope: PortfolioScope;
  userId: string | null;
}

/** Intervalo de datas inclusivo (AAAA-MM-DD). */
export interface DateRange {
  from: string;
  to: string;
}

// SQL bruto com tenant explícito: basePrisma + `brokerage_id` em todas as subconsultas.
function query<T>(sql: Prisma.Sql): Promise<T[]> {
  return basePrisma.$queryRaw<T[]>(sql);
}

const OPEN_PROPOSAL = Prisma.sql`('SENT', 'UNDER_ANALYSIS', 'APPROVED')`;
const OPEN_CLAIM = Prisma.sql`('REPORTED', 'UNDER_ANALYSIS', 'PENDING_DOCUMENTS', 'APPROVED')`;

export interface KpiRow {
  active_policies: number;
  active_net_premium: string;
  active_clients: number;
  open_proposals: number;
  open_claims: number;
  renewals_next_30: number;
}

export async function kpis(c: DashboardSqlContext, today: string): Promise<KpiRow> {
  const b = c.brokerageId;
  const [row] = await query<KpiRow>(Prisma.sql`
    SELECT
      (SELECT COUNT(*)::int FROM policies p
        WHERE p.brokerage_id = ${b} AND p.status = 'ACTIVE' AND ${policyScopeSql(c.scope, b)}
      ) AS active_policies,
      (SELECT COALESCE(SUM(p.net_premium + COALESCE(e.delta, 0)), 0)::text FROM policies p
        LEFT JOIN ${issuedDeltaSql(b)} e ON e.policy_id = p.id
        WHERE p.brokerage_id = ${b} AND p.status = 'ACTIVE' AND ${policyScopeSql(c.scope, b)}
      ) AS active_net_premium,
      (SELECT COUNT(*)::int FROM clients c
        WHERE c.brokerage_id = ${b} AND c.status = 'ACTIVE' AND ${clientScopeSql(c.scope, b)}
      ) AS active_clients,
      (SELECT COUNT(*)::int FROM proposals pr
        WHERE pr.brokerage_id = ${b} AND pr.deleted_at IS NULL AND pr.status IN ${OPEN_PROPOSAL}
          AND ${policyScopeSql(c.scope, b, 'pr')}
      ) AS open_proposals,
      (SELECT COUNT(*)::int FROM claims cl JOIN policies p ON p.id = cl.policy_id
        WHERE cl.brokerage_id = ${b} AND p.brokerage_id = ${b} AND cl.status IN ${OPEN_CLAIM}
          AND ${policyScopeSql(c.scope, b)}
      ) AS open_claims,
      (SELECT COUNT(*)::int FROM renewals r JOIN policies p ON p.id = r.previous_policy_id
        WHERE r.brokerage_id = ${b} AND p.brokerage_id = ${b}
          AND r.status IN ('PENDING', 'IN_PROGRESS')
          AND r.due_date BETWEEN ${today}::date AND ${today}::date + 30
          AND ${policyScopeSql(c.scope, b)}
      ) AS renewals_next_30
  `);
  return row!;
}

export interface ConversionRow {
  decided: number;
  converted: number;
}

/** Propostas decididas (aprovadas ou recusadas) no intervalo e quantas viraram apólice. */
export async function conversion(c: DashboardSqlContext, range: DateRange): Promise<ConversionRow> {
  const b = c.brokerageId;
  const [row] = await query<ConversionRow>(Prisma.sql`
    SELECT COUNT(*)::int AS decided,
           (COUNT(*) FILTER (WHERE pr.status = 'CONVERTED'))::int AS converted
      FROM proposals pr
     WHERE pr.brokerage_id = ${b} AND pr.deleted_at IS NULL AND pr.decided_at IS NOT NULL
       AND ${spDateSql('pr.decided_at')} BETWEEN ${range.from}::date AND ${range.to}::date
       AND ${policyScopeSql(c.scope, b, 'pr')}
  `);
  return row!;
}

export interface FinancialRow {
  received: string;
  receivable: string;
  expected: string;
  splits_payable: string;
}

/** Só para o escopo "toda a corretora" (owner, admin, manager). */
export async function financial(brokerageId: string, range: DateRange): Promise<FinancialRow> {
  const b = brokerageId;
  const [row] = await query<FinancialRow>(Prisma.sql`
    SELECT
      (SELECT COALESCE(SUM(cm.amount), 0)::text FROM commissions cm
        WHERE cm.brokerage_id = ${b} AND cm.kind = 'REGULAR' AND cm.status = 'SETTLED'
          AND cm.settled_at BETWEEN ${range.from}::date AND ${range.to}::date
      ) AS received,
      (SELECT COALESCE(SUM(cm.amount), 0)::text FROM commissions cm
        WHERE cm.brokerage_id = ${b} AND cm.kind = 'REGULAR' AND cm.status = 'PENDING'
      ) AS receivable,
      (SELECT COALESCE(SUM(ROUND(i.net_amount * p.commission_rate_percent / 100, 2)), 0)::text
         FROM policy_installments i JOIN policies p ON p.id = i.policy_id
        WHERE i.brokerage_id = ${b} AND p.brokerage_id = ${b} AND i.status IN ('PENDING', 'OVERDUE')
      ) AS expected,
      (SELECT COALESCE(SUM(s.amount), 0)::text
         FROM commission_splits s JOIN commissions cm ON cm.id = s.commission_id
        WHERE s.brokerage_id = ${b} AND cm.brokerage_id = ${b} AND s.status = 'PENDING'
          AND (s.kind = 'REVERSAL' OR cm.status = 'SETTLED')
      ) AS splits_payable
  `);
  return row!;
}

export interface MonthProductionRow {
  month: string;
  net_premium: string;
  policies: number;
}

export function monthlyProduction(
  c: DashboardSqlContext,
  range: DateRange,
): Promise<MonthProductionRow[]> {
  const b = c.brokerageId;
  return query<MonthProductionRow>(Prisma.sql`
    SELECT to_char(p.issue_date, 'YYYY-MM') AS month,
           SUM(p.net_premium)::text AS net_premium,
           COUNT(*)::int AS policies
      FROM policies p
     WHERE p.brokerage_id = ${b}
       AND p.issue_date BETWEEN ${range.from}::date AND ${range.to}::date
       AND ${policyScopeSql(c.scope, b)}
     GROUP BY 1
  `);
}

export interface PremiumShareRow {
  id: string;
  name: string;
  premium: string;
}

/** Prêmio vigente (líquido + endossos emitidos) das apólices ACTIVE, agrupado. */
export function activePremiumBy(
  c: DashboardSqlContext,
  by: 'insurer' | 'line',
): Promise<PremiumShareRow[]> {
  const b = c.brokerageId;
  const join =
    by === 'insurer'
      ? Prisma.sql`JOIN insurers g ON g.id = p.insurer_id AND g.brokerage_id = ${b}`
      : Prisma.sql`JOIN insurance_lines g ON g.id = p.line_id AND g.brokerage_id = ${b}`;
  return query<PremiumShareRow>(Prisma.sql`
    SELECT g.id, g.name, SUM(p.net_premium + COALESCE(e.delta, 0))::text AS premium
      FROM policies p
      ${join}
      LEFT JOIN ${issuedDeltaSql(b)} e ON e.policy_id = p.id
     WHERE p.brokerage_id = ${b} AND p.status = 'ACTIVE' AND ${policyScopeSql(c.scope, b)}
     GROUP BY g.id, g.name
     ORDER BY SUM(p.net_premium + COALESCE(e.delta, 0)) DESC, g.name ASC
  `);
}

export interface FunnelRow {
  id: string;
  name: string;
  color: string;
  kind: 'OPEN' | 'WON';
  position: number;
  count: number;
  expected_premium: string;
}

/** Uma linha por etapa OPEN e pela WON: negociações abertas + ganhas no intervalo. */
export function dealFunnel(c: DashboardSqlContext, range: DateRange): Promise<FunnelRow[]> {
  const b = c.brokerageId;
  return query<FunnelRow>(Prisma.sql`
    SELECT s.id, s.name, s.color, s.kind::text AS kind, s.position,
           COUNT(d.id)::int AS count,
           COALESCE(SUM(d.expected_premium), 0)::text AS expected_premium
      FROM pipeline_stages s
      LEFT JOIN deals d
        ON d.stage_id = s.id AND d.brokerage_id = ${b}
       AND ${dealScopeSql(c.scope, b, c.userId)}
       AND (s.kind = 'OPEN'
            OR (d.won_at IS NOT NULL
                AND ${spDateSql('d.won_at')} BETWEEN ${range.from}::date AND ${range.to}::date))
     WHERE s.brokerage_id = ${b} AND s.kind IN ('OPEN', 'WON')
     GROUP BY s.id, s.name, s.color, s.kind, s.position
     ORDER BY s.position
  `);
}

export interface ClaimsMonthRow {
  month: string;
  status: string;
  count: number;
}

export function claimsByMonth(c: DashboardSqlContext, range: DateRange): Promise<ClaimsMonthRow[]> {
  const b = c.brokerageId;
  return query<ClaimsMonthRow>(Prisma.sql`
    SELECT to_char(cl.reported_date, 'YYYY-MM') AS month, cl.status::text AS status,
           COUNT(*)::int AS count
      FROM claims cl JOIN policies p ON p.id = cl.policy_id
     WHERE cl.brokerage_id = ${b} AND p.brokerage_id = ${b}
       AND cl.reported_date BETWEEN ${range.from}::date AND ${range.to}::date
       AND ${policyScopeSql(c.scope, b)}
     GROUP BY 1, 2
  `);
}

export interface CommissionsMonthRow {
  month: string;
  received: string;
  reversals: string;
}

/** Recebidas pela data de liquidação; estornos (valor absoluto) pela competência. */
export function commissionsByMonth(
  brokerageId: string,
  range: DateRange,
): Promise<CommissionsMonthRow[]> {
  const b = brokerageId;
  return query<CommissionsMonthRow>(Prisma.sql`
    SELECT t.month, SUM(t.received)::text AS received, SUM(t.reversals)::text AS reversals
      FROM (
        SELECT to_char(cm.settled_at, 'YYYY-MM') AS month, cm.amount AS received, 0 AS reversals
          FROM commissions cm
         WHERE cm.brokerage_id = ${b} AND cm.kind = 'REGULAR' AND cm.status = 'SETTLED'
           AND cm.settled_at BETWEEN ${range.from}::date AND ${range.to}::date
        UNION ALL
        SELECT to_char(cm.competence_date, 'YYYY-MM'), 0, -cm.amount
          FROM commissions cm
         WHERE cm.brokerage_id = ${b} AND cm.kind = 'REVERSAL' AND cm.status <> 'CANCELLED'
           AND cm.competence_date BETWEEN ${range.from}::date AND ${range.to}::date
      ) t
     GROUP BY t.month
  `);
}

export interface TopProducerRow {
  id: string;
  name: string;
  premium: string;
  policies: number;
}

export function topProducers(c: DashboardSqlContext, range: DateRange): Promise<TopProducerRow[]> {
  const b = c.brokerageId;
  return query<TopProducerRow>(Prisma.sql`
    SELECT pa.id, pa.name, SUM(p.net_premium)::text AS premium, COUNT(*)::int AS policies
      FROM policies p JOIN partners pa ON pa.id = p.producer_id AND pa.brokerage_id = ${b}
     WHERE p.brokerage_id = ${b}
       AND p.issue_date BETWEEN ${range.from}::date AND ${range.to}::date
       AND ${policyScopeSql(c.scope, b)}
     GROUP BY pa.id, pa.name
     ORDER BY SUM(p.net_premium) DESC, pa.name ASC
     LIMIT 10
  `);
}

export interface InsightCountsRow {
  renewals_not_started: number;
  installments_overdue_15: number;
  claims_stale_30: number;
  deals_past_close: number;
  proposals_expiring_7: number;
}

/** Contagens das regras de insight (seção 8.15), todas dentro do escopo. */
export async function insightCounts(
  c: DashboardSqlContext,
  today: string,
): Promise<InsightCountsRow> {
  const b = c.brokerageId;
  const [row] = await query<InsightCountsRow>(Prisma.sql`
    SELECT
      (SELECT COUNT(*)::int FROM policies p
         LEFT JOIN renewals r ON r.previous_policy_id = p.id AND r.brokerage_id = ${b}
        WHERE p.brokerage_id = ${b} AND p.status = 'ACTIVE'
          AND p.end_date BETWEEN ${today}::date AND ${today}::date + 30
          AND (r.id IS NULL OR r.status = 'PENDING')
          AND ${policyScopeSql(c.scope, b)}
      ) AS renewals_not_started,
      (SELECT COUNT(*)::int FROM policy_installments i JOIN policies p ON p.id = i.policy_id
        WHERE i.brokerage_id = ${b} AND p.brokerage_id = ${b}
          AND i.status IN ('PENDING', 'OVERDUE') AND i.due_date < ${today}::date - 15
          AND ${policyScopeSql(c.scope, b)}
      ) AS installments_overdue_15,
      (SELECT COUNT(*)::int FROM claims cl JOIN policies p ON p.id = cl.policy_id
        WHERE cl.brokerage_id = ${b} AND p.brokerage_id = ${b} AND cl.status IN ${OPEN_CLAIM}
          AND cl.reported_date < ${today}::date - 30
          AND ${policyScopeSql(c.scope, b)}
      ) AS claims_stale_30,
      (SELECT COUNT(*)::int FROM deals d JOIN pipeline_stages s ON s.id = d.stage_id
        WHERE d.brokerage_id = ${b} AND s.brokerage_id = ${b} AND s.kind = 'OPEN'
          AND d.expected_close_date < ${today}::date
          AND ${dealScopeSql(c.scope, b, c.userId)}
      ) AS deals_past_close,
      (SELECT COUNT(*)::int FROM proposals pr
        WHERE pr.brokerage_id = ${b} AND pr.deleted_at IS NULL AND pr.status IN ${OPEN_PROPOSAL}
          AND pr.valid_until BETWEEN ${today}::date AND ${today}::date + 7
          AND ${policyScopeSql(c.scope, b, 'pr')}
      ) AS proposals_expiring_7
  `);
  return row!;
}

export interface OldPendingCommissionsRow {
  count: number;
  amount: string;
}

/** Comissões REGULAR pendentes com competência há mais de 60 dias (só gestão). */
export async function oldPendingCommissions(
  brokerageId: string,
  today: string,
): Promise<OldPendingCommissionsRow> {
  const [row] = await query<OldPendingCommissionsRow>(Prisma.sql`
    SELECT COUNT(*)::int AS count, COALESCE(SUM(cm.amount), 0)::text AS amount
      FROM commissions cm
     WHERE cm.brokerage_id = ${brokerageId} AND cm.kind = 'REGULAR' AND cm.status = 'PENDING'
       AND cm.competence_date < ${today}::date - 60
  `);
  return row!;
}
