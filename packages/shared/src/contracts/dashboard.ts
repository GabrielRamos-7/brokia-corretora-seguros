// Contratos do dashboard (PRD, seções 8.15 e 9.16). Um único payload por período, sempre dentro do
// escopo de carteira do usuário. Valores monetários em string com 2 casas ("1234.56").
import { z } from 'zod';
import { claimStatusSchema } from './claims.js';
import { stageKindSchema } from './crm.js';

export const DASHBOARD_PERIODS = ['30d', '90d', '12m', 'ytd'] as const;
export const dashboardPeriodSchema = z.enum(DASHBOARD_PERIODS);
export type DashboardPeriod = z.infer<typeof dashboardPeriodSchema>;

export const DASHBOARD_PERIOD_LABELS: Record<DashboardPeriod, string> = {
  '30d': 'Últimos 30 dias',
  '90d': 'Últimos 90 dias',
  '12m': 'Últimos 12 meses',
  ytd: 'Ano até hoje',
};

export const dashboardQuerySchema = z.object({
  period: dashboardPeriodSchema.default('30d'),
});
export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

const money = z.string();
/** Mês no formato AAAA-MM. */
const month = z.string().regex(/^\d{4}-\d{2}$/);

export const dashboardKpisSchema = z.object({
  activePolicies: z.number().int(),
  activeClients: z.number().int(),
  /** Σ prêmio líquido vigente (prêmio líquido + endossos emitidos) das apólices ACTIVE. */
  activeNetPremium: money,
  /** Propostas SENT, UNDER_ANALYSIS e APPROVED. */
  openProposals: z.number().int(),
  /** Sinistros REPORTED, UNDER_ANALYSIS, PENDING_DOCUMENTS e APPROVED. */
  openClaims: z.number().int(),
  /** Renovações PENDING ou IN_PROGRESS com vencimento entre hoje e hoje + 30 dias. */
  renewalsNext30Days: z.number().int(),
  /** Propostas decididas (aprovadas ou recusadas) no período. */
  decidedProposals: z.number().int(),
  /** Das decididas no período, as que viraram apólice. */
  convertedProposals: z.number().int(),
  /** convertidas ÷ decididas × 100, com 1 casa; null sem propostas decididas no período. */
  conversionRate: z.number().nullable(),
});
export type DashboardKpis = z.infer<typeof dashboardKpisSchema>;

/** Só para owner, admin e manager (null para os demais papéis). */
export const dashboardFinancialSchema = z.object({
  /** Comissões REGULAR liquidadas com data de liquidação no período. */
  commissionReceived: money,
  /** Comissões REGULAR pendentes (todas, independentemente do período). */
  commissionReceivable: money,
  /** C15: Σ round2(netAmount × taxa) das parcelas PENDING/OVERDUE (todas). */
  commissionExpected: money,
  /** Repasses PENDING liberados (comissão de origem já liquidada), estornos descontados. */
  splitsPayable: money,
});
export type DashboardFinancial = z.infer<typeof dashboardFinancialSchema>;

export const dashboardProductionPointSchema = z.object({
  month,
  netPremium: money,
  policies: z.number().int(),
});

export const dashboardShareSchema = z.object({
  /** null na fatia "Outras". */
  id: z.uuid().nullable(),
  name: z.string(),
  premium: money,
  /** Participação no total, com 1 casa. */
  percent: z.number(),
});
export type DashboardShare = z.infer<typeof dashboardShareSchema>;

export const dashboardFunnelLevelSchema = z.object({
  stageId: z.uuid(),
  name: z.string(),
  color: z.string(),
  kind: stageKindSchema,
  count: z.number().int(),
  expectedPremium: money,
});
export type DashboardFunnelLevel = z.infer<typeof dashboardFunnelLevelSchema>;

export const dashboardClaimsMonthSchema = z.object({
  month,
  total: z.number().int(),
  /** Quantidade por status (todos os status presentes, zero quando não há). */
  byStatus: z.record(claimStatusSchema, z.number().int()),
});
export type DashboardClaimsMonth = z.infer<typeof dashboardClaimsMonthSchema>;

export const dashboardCommissionsMonthSchema = z.object({
  month,
  /** REGULAR liquidadas no mês (data de liquidação). */
  received: money,
  /** Valor absoluto dos estornos (REVERSAL não cancelados) com competência no mês. */
  reversals: money,
});
export type DashboardCommissionsMonth = z.infer<typeof dashboardCommissionsMonthSchema>;

export const dashboardTopProducerSchema = z.object({
  producerId: z.uuid(),
  name: z.string(),
  premium: money,
  policies: z.number().int(),
});
export type DashboardTopProducer = z.infer<typeof dashboardTopProducerSchema>;

export const INSIGHT_SEVERITIES = ['info', 'attention'] as const;
export const insightSeveritySchema = z.enum(INSIGHT_SEVERITIES);
export type InsightSeverity = z.infer<typeof insightSeveritySchema>;

export const INSIGHT_CODES = [
  'RENEWALS_NOT_STARTED',
  'INSURER_CONCENTRATION',
  'INSTALLMENTS_OVERDUE',
  'CONVERSION_CHANGE',
  'CLAIMS_STALE',
  'DEALS_PAST_CLOSE_DATE',
  'PROPOSALS_EXPIRING',
  'COMMISSIONS_PENDING_OLD',
] as const;
export const insightCodeSchema = z.enum(INSIGHT_CODES);
export type InsightCode = z.infer<typeof insightCodeSchema>;

export const dashboardInsightSchema = z.object({
  code: insightCodeSchema,
  severity: insightSeveritySchema,
  /** Frase pronta em pt-BR, gerada por regra determinística (não por IA). */
  message: z.string(),
  /** Caminho relativo do frontend com os filtros correspondentes. */
  link: z.string(),
});
export type DashboardInsight = z.infer<typeof dashboardInsightSchema>;

export const dashboardResponseSchema = z.object({
  period: dashboardPeriodSchema,
  /** Intervalo do período (datas inclusivas, America/Sao_Paulo). */
  from: z.iso.date(),
  to: z.iso.date(),
  /** Quando o payload foi calculado (pode vir do cache por até o TTL). */
  generatedAt: z.iso.datetime(),
  kpis: dashboardKpisSchema,
  financial: dashboardFinancialSchema.nullable(),
  /** Últimos 12 meses (inclui o atual), por data de emissão. */
  monthlyProduction: z.array(dashboardProductionPointSchema),
  /** Prêmio vigente: top 8 seguradoras + "Outras". */
  premiumByInsurer: z.array(dashboardShareSchema),
  premiumByLine: z.array(dashboardShareSchema),
  /** Etapas OPEN na ordem do pipeline + a etapa WON (ganhas no período). */
  dealFunnel: z.array(dashboardFunnelLevelSchema),
  /** Últimos 12 meses, por data de comunicação. */
  claimsByMonth: z.array(dashboardClaimsMonthSchema),
  /** Últimos 12 meses; só owner, admin e manager. */
  commissionsByMonth: z.array(dashboardCommissionsMonthSchema).nullable(),
  /** Prêmio emitido no período por produtor (top 10); só escopos "toda a corretora" e agente. */
  topProducers: z.array(dashboardTopProducerSchema).nullable(),
  /** Até 6, os de atenção primeiro. */
  insights: z.array(dashboardInsightSchema),
});
export type DashboardResponse = z.infer<typeof dashboardResponseSchema>;
