// Dashboard (PRD, seção 8.15). Sem dependência do Fastify. O payload é calculado por escopo de
// carteira e período e fica no cache por até o TTL (D-95). No escopo "toda a corretora" o payload em
// cache inclui os blocos financeiros; eles são retirados na saída para quem não tem
// `dashboard:view-commissions` (staff), então o mesmo cache serve gestão e staff.
import {
  CLAIM_STATUSES,
  type ClaimStatus,
  type DashboardInsight,
  type DashboardPeriod,
  type DashboardResponse,
  type DashboardShare,
} from '@brokia/shared';
import { assertCan, can } from '../../shared/auth/assert-can.js';
import { buildPortfolioScope } from '../../shared/auth/portfolio-scope.js';
import { cachedDashboard, dashboardCacheKey } from '../../shared/cache/dashboard-cache.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { addDays, addMonths, daysBetween, todayInSaoPaulo } from '../../shared/date/date.js';
import { D, toApi } from '../../shared/money/money.js';
import type { Decimal } from 'decimal.js';
import * as repo from './dashboard.repository.js';

const MAX_INSIGHTS = 6;
const TOP_INSURERS = 8;

/** Insights que dependem de dados financeiros da corretora (retirados junto com `financial`). */
const FINANCIAL_INSIGHTS = new Set<DashboardInsight['code']>(['COMMISSIONS_PENDING_OLD']);

/** Payload guardado no cache: insights ainda sem corte (o corte vem depois do filtro por papel). */
type CachedDashboard = DashboardResponse;

// ---------- Períodos ----------

/** Intervalo inclusivo do período, terminando hoje (America/Sao_Paulo). */
export function periodRange(period: DashboardPeriod, today: string): repo.DateRange {
  switch (period) {
    case '30d':
      return { from: addDays(today, -29), to: today };
    case '90d':
      return { from: addDays(today, -89), to: today };
    case '12m':
      return { from: addDays(addMonths(today, -12), 1), to: today };
    case 'ytd':
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
  }
}

/** Período anterior de mesma duração, imediatamente antes. */
export function previousRange(range: repo.DateRange): repo.DateRange {
  const length = daysBetween(range.from, range.to) + 1;
  return { from: addDays(range.from, -length), to: addDays(range.from, -1) };
}

/** Os 12 meses que terminam no mês de hoje (AAAA-MM), do mais antigo ao atual. */
export function last12Months(today: string): string[] {
  const first = `${today.slice(0, 7)}-01`;
  return Array.from({ length: 12 }, (_, i) => addMonths(first, i - 11).slice(0, 7));
}

// ---------- Formatação dos insights (pt-BR) ----------

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const decimal1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

function percentOfTotal(part: string, total: Decimal): number {
  if (total.lte(0)) return 0;
  return new D(part).div(total).mul(100).toDecimalPlaces(1).toNumber();
}

// ---------- Montagem ----------

function shares(rows: repo.PremiumShareRow[], limit?: number): DashboardShare[] {
  const total = rows.reduce((acc, row) => acc.plus(row.premium), new D(0));
  const head = limit === undefined ? rows : rows.slice(0, limit);
  const result: DashboardShare[] = head.map((row) => ({
    id: row.id,
    name: row.name,
    premium: toApi(row.premium),
    percent: percentOfTotal(row.premium, total),
  }));
  const rest = limit === undefined ? [] : rows.slice(limit);
  if (rest.length > 0) {
    const others = rest.reduce((acc, row) => acc.plus(row.premium), new D(0));
    result.push({
      id: null,
      name: 'Outras',
      premium: toApi(others),
      percent: percentOfTotal(others.toString(), total),
    });
  }
  return result;
}

function conversionRate(row: repo.ConversionRow): number | null {
  if (row.decided === 0) return null;
  return new D(row.converted).div(row.decided).mul(100).toDecimalPlaces(1).toNumber();
}

interface InsightInput {
  counts: repo.InsightCountsRow;
  insurers: DashboardShare[];
  current: repo.ConversionRow;
  previous: repo.ConversionRow;
  oldCommissions: repo.OldPendingCommissionsRow | null;
}

/** Regras determinísticas (seção 8.15). Ordem: atenção primeiro, depois a ordem das regras. */
export function buildInsights(input: InsightInput): DashboardInsight[] {
  const { counts } = input;
  const list: DashboardInsight[] = [];

  if (counts.renewals_not_started > 0) {
    const n = counts.renewals_not_started;
    list.push({
      code: 'RENEWALS_NOT_STARTED',
      severity: 'attention',
      message: `${n} ${plural(n, 'apólice vence', 'apólices vencem')} nos próximos 30 dias sem renovação iniciada`,
      link: '/renewals?status=PENDING&due=30',
    });
  }

  if (counts.installments_overdue_15 > 0) {
    const n = counts.installments_overdue_15;
    list.push({
      code: 'INSTALLMENTS_OVERDUE',
      severity: 'attention',
      message: `${n} ${plural(n, 'parcela está vencida', 'parcelas estão vencidas')} há mais de 15 dias`,
      link: '/policies?status=ACTIVE',
    });
  }

  const top = input.insurers.find((share) => share.id !== null);
  if (top && top.percent >= 40) {
    list.push({
      code: 'INSURER_CONCENTRATION',
      severity: top.percent >= 50 ? 'attention' : 'info',
      message: `A seguradora ${top.name} concentra ${decimal1.format(top.percent)}% da carteira`,
      link: `/policies?status=ACTIVE&insurerId=${top.id}`,
    });
  }

  const currentRate = conversionRate(input.current);
  const previousRate = conversionRate(input.previous);
  if (
    currentRate !== null &&
    previousRate !== null &&
    input.current.decided >= 3 &&
    input.previous.decided >= 3
  ) {
    const diff = new D(currentRate).minus(previousRate).toDecimalPlaces(1).toNumber();
    if (Math.abs(diff) >= 5) {
      list.push({
        code: 'CONVERSION_CHANGE',
        severity: diff < 0 ? 'attention' : 'info',
        message: `A conversão ${diff < 0 ? 'caiu' : 'subiu'} ${decimal1.format(Math.abs(diff))} p.p. em relação ao período anterior`,
        link: '/proposals',
      });
    }
  }

  if (counts.claims_stale_30 > 0) {
    const n = counts.claims_stale_30;
    list.push({
      code: 'CLAIMS_STALE',
      severity: 'attention',
      message: `${n} ${plural(n, 'sinistro aberto', 'sinistros abertos')} há mais de 30 dias`,
      link: '/claims',
    });
  }

  if (input.oldCommissions && input.oldCommissions.count > 0) {
    const { count, amount } = input.oldCommissions;
    list.push({
      code: 'COMMISSIONS_PENDING_OLD',
      severity: 'attention',
      message: `${brl.format(Number(amount))} em ${count} ${plural(count, 'comissão pendente', 'comissões pendentes')} há mais de 60 dias`,
      link: '/commissions?status=PENDING&kind=REGULAR',
    });
  }

  if (counts.deals_past_close > 0) {
    const n = counts.deals_past_close;
    list.push({
      code: 'DEALS_PAST_CLOSE_DATE',
      severity: 'info',
      message: `${n} ${plural(n, 'negociação aberta está', 'negociações abertas estão')} com a previsão de fechamento vencida`,
      link: '/crm?view=grid&status=OPEN',
    });
  }

  if (counts.proposals_expiring_7 > 0) {
    const n = counts.proposals_expiring_7;
    list.push({
      code: 'PROPOSALS_EXPIRING',
      severity: 'info',
      message: `${n} ${plural(n, 'proposta em aberto perde', 'propostas em aberto perdem')} a validade nos próximos 7 dias`,
      link: '/proposals',
    });
  }

  // sort estável: mantém a ordem das regras dentro de cada severidade.
  return list.sort(
    (a, b) => Number(b.severity === 'attention') - Number(a.severity === 'attention'),
  );
}

async function compute(ctx: RequestContext, period: DashboardPeriod): Promise<CachedDashboard> {
  const scope = buildPortfolioScope(ctx);
  const c: repo.DashboardSqlContext = { brokerageId: ctx.brokerageId, scope, userId: ctx.userId };
  const today = todayInSaoPaulo();
  const range = periodRange(period, today);
  const months = last12Months(today);
  const yearRange = { from: `${months[0]}-01`, to: today };
  const withFinancial = scope.kind === 'all';

  // Consultas independentes; cada uma usa uma conexão do pool.
  const [
    kpis,
    current,
    previous,
    production,
    byInsurer,
    byLine,
    funnel,
    claims,
    counts,
    producers,
    financial,
    commissions,
    oldCommissions,
  ] = await Promise.all([
    repo.kpis(c, today),
    repo.conversion(c, range),
    repo.conversion(c, previousRange(range)),
    repo.monthlyProduction(c, yearRange),
    repo.activePremiumBy(c, 'insurer'),
    repo.activePremiumBy(c, 'line'),
    repo.dealFunnel(c, range),
    repo.claimsByMonth(c, yearRange),
    repo.insightCounts(c, today),
    scope.kind === 'all' || scope.kind === 'agent' ? repo.topProducers(c, range) : null,
    withFinancial ? repo.financial(ctx.brokerageId, range) : null,
    withFinancial ? repo.commissionsByMonth(ctx.brokerageId, yearRange) : null,
    withFinancial ? repo.oldPendingCommissions(ctx.brokerageId, today) : null,
  ]);

  const productionByMonth = new Map(production.map((row) => [row.month, row]));
  const claimsMonths = new Map<string, Record<ClaimStatus, number>>();
  for (const month of months) {
    claimsMonths.set(
      month,
      Object.fromEntries(CLAIM_STATUSES.map((s) => [s, 0])) as Record<ClaimStatus, number>,
    );
  }
  for (const row of claims) {
    const bucket = claimsMonths.get(row.month);
    if (bucket) bucket[row.status as ClaimStatus] = row.count;
  }
  const commissionsByMonth = commissions ? new Map(commissions.map((r) => [r.month, r])) : null;

  const insurers = shares(byInsurer, TOP_INSURERS);
  const openStages = funnel.filter((row) => row.kind === 'OPEN');
  const wonStage = funnel.filter((row) => row.kind === 'WON');

  return {
    period,
    from: range.from,
    to: range.to,
    generatedAt: new Date().toISOString(),
    kpis: {
      activePolicies: kpis.active_policies,
      activeClients: kpis.active_clients,
      activeNetPremium: toApi(kpis.active_net_premium),
      openProposals: kpis.open_proposals,
      openClaims: kpis.open_claims,
      renewalsNext30Days: kpis.renewals_next_30,
      decidedProposals: current.decided,
      convertedProposals: current.converted,
      conversionRate: conversionRate(current),
    },
    financial: financial
      ? {
          commissionReceived: toApi(financial.received),
          commissionReceivable: toApi(financial.receivable),
          commissionExpected: toApi(financial.expected),
          splitsPayable: toApi(financial.splits_payable),
        }
      : null,
    monthlyProduction: months.map((month) => {
      const row = productionByMonth.get(month);
      return {
        month,
        netPremium: toApi(row?.net_premium ?? 0),
        policies: row?.policies ?? 0,
      };
    }),
    premiumByInsurer: insurers,
    premiumByLine: shares(byLine),
    dealFunnel: [...openStages, ...wonStage].map((row) => ({
      stageId: row.id,
      name: row.name,
      color: row.color,
      kind: row.kind,
      count: row.count,
      expectedPremium: toApi(row.expected_premium),
    })),
    claimsByMonth: months.map((month) => {
      const byStatus = claimsMonths.get(month)!;
      return {
        month,
        total: Object.values(byStatus).reduce((acc, n) => acc + n, 0),
        byStatus,
      };
    }),
    commissionsByMonth: commissionsByMonth
      ? months.map((month) => {
          const row = commissionsByMonth.get(month);
          return {
            month,
            received: toApi(row?.received ?? 0),
            reversals: toApi(row?.reversals ?? 0),
          };
        })
      : null,
    topProducers: producers
      ? producers.map((row) => ({
          producerId: row.id,
          name: row.name,
          premium: toApi(row.premium),
          policies: row.policies,
        }))
      : null,
    insights: buildInsights({ counts, insurers, current, previous, oldCommissions }),
  };
}

export async function getDashboard(
  ctx: RequestContext,
  period: DashboardPeriod,
): Promise<DashboardResponse> {
  assertCan(ctx, 'dashboard', 'read');
  const scope = buildPortfolioScope(ctx);
  const key = dashboardCacheKey(ctx.brokerageId, scope, period);
  const cached = await cachedDashboard(key, () => compute(ctx, period));

  const seesFinancial = can(ctx, 'dashboard', 'view-commissions');
  const insights = seesFinancial
    ? cached.insights
    : cached.insights.filter((insight) => !FINANCIAL_INSIGHTS.has(insight.code));
  return {
    ...cached,
    financial: seesFinancial ? cached.financial : null,
    commissionsByMonth: seesFinancial ? cached.commissionsByMonth : null,
    insights: insights.slice(0, MAX_INSIGHTS),
  };
}
