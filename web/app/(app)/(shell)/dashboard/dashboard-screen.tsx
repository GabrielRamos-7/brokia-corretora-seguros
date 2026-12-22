'use client';

// Dashboard (PRD, seções 8.15 e 12.3): um único GET /dashboard?period= com KPIs, gráficos, funil,
// top produtores e insights. Nenhuma métrica é calculada aqui. Os blocos financeiros (KPIs de
// comissão e comissões por mês) e o top produtores só aparecem quando a API os envia: para os
// papéis sem acesso eles chegam `null` e o bloco some.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  CLAIM_STATUS_LABELS,
  CLAIM_STATUSES,
  DASHBOARD_PERIOD_LABELS,
  DASHBOARD_PERIODS,
  dashboardPeriodSchema,
  type DashboardPeriod,
  type DashboardResponse,
} from '@brokia/shared';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { cn } from '@/lib/cn';
import { formatDateOnly, formatDateTime, firstName, formatMoney } from '@/lib/format';
import { AreaChart } from '@/components/charts/area-chart';
import { BarChart } from '@/components/charts/bar-chart';
import { seriesColor, CHART_TOKENS, type ChartConfig } from '@/components/charts/chart';
import { ChartCard } from '@/components/charts/chart-card';
import { DonutChart } from '@/components/charts/donut-chart';
import { FunnelChart } from '@/components/charts/funnel-chart';
import { TotalsStrip } from '@/components/domain/commissions/totals-strip';
import { NoAccess } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { useMeData } from '@/hooks/use-me';
import { usePermissions } from '@/hooks/use-permissions';
import { InsightsList } from './insights-list';
import { KpiGrid, KpiGridSkeleton } from './kpi-grid';
import { TopProducers } from './top-producers';

const PERIOD_SHORT: Record<DashboardPeriod, string> = {
  '30d': '30 dias',
  '90d': '90 dias',
  '12m': '12 meses',
  ytd: 'No ano',
};

const productionConfig = {
  netPremium: { label: 'Prêmio líquido emitido', color: seriesColor(0), format: 'money' },
  policies: { label: 'Apólices emitidas', color: seriesColor(1), format: 'int' },
} satisfies ChartConfig;

const insurerConfig = {
  premium: { label: 'Prêmio vigente', color: seriesColor(0), format: 'money' },
} satisfies ChartConfig;

const commissionsConfig = {
  received: { label: 'Recebidas', color: CHART_TOKENS.positive, format: 'money' },
  reversals: { label: 'Estornos', color: CHART_TOKENS.negative, format: 'money' },
} satisfies ChartConfig;

const claimsConfig: ChartConfig = Object.fromEntries(
  CLAIM_STATUSES.map((status, index) => [
    status,
    { label: CLAIM_STATUS_LABELS[status], color: seriesColor(index), format: 'int' },
  ]),
);

/** Cor da etapa do CRM (token da allowlist) como variável CSS do tema. */
const stageColor = (token: string) => `var(--color-${token})`;

function usePeriod(): [DashboardPeriod, (period: DashboardPeriod) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const parsed = dashboardPeriodSchema.safeParse(searchParams.get('period'));
  const period = parsed.success ? parsed.data : '30d';
  const setPeriod = (next: DashboardPeriod) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === '30d') params.delete('period');
    else params.set('period', next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  return [period, setPeriod];
}

function useDashboard(period: DashboardPeriod, enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', { period }],
    queryFn: ({ signal }) => api<DashboardResponse>('/dashboard', { query: { period }, signal }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando o dashboard" className="flex flex-col gap-6">
      <KpiGridSkeleton />
      <div className="grid gap-6 xl:grid-cols-12">
        <Skeleton className="h-96 rounded-panel xl:col-span-8" />
        <Skeleton className="h-96 rounded-panel xl:col-span-4" />
      </div>
    </div>
  );
}

export function DashboardScreen() {
  const me = useMeData();
  const { can } = usePermissions();
  const allowed = can('dashboard', 'read');
  const [period, setPeriod] = usePeriod();
  const query = useDashboard(period, allowed);
  const data = query.data;
  const switching = query.isPlaceholderData;

  if (!allowed) return <NoAccess />;

  const periodLabel = DASHBOARD_PERIOD_LABELS[period];
  const claimSeries = data
    ? CLAIM_STATUSES.filter((status) => data.claimsByMonth.some((m) => m.byStatus[status] > 0))
    : [];
  const claimsRows = data?.claimsByMonth.map((m) => ({ month: m.month, ...m.byStatus })) ?? [];
  const hasProduction = !!data?.monthlyProduction.some(
    (p) => p.policies > 0 || Number(p.netPremium) !== 0,
  );
  const hasCommissions = !!data?.commissionsByMonth?.some(
    (m) => Number(m.received) !== 0 || Number(m.reversals) !== 0,
  );
  const hasFunnel = !!data?.dealFunnel.some((level) => level.count > 0);
  const showTop = !!data?.topProducers;
  const showCommissions = !!data?.commissionsByMonth;

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Visão geral"
        title={
          <>
            Olá, {firstName(me.user.name)}. <span className="text-forest-800">Sua carteira.</span>
          </>
        }
        description={
          data ? (
            <>
              {periodLabel}: {formatDateOnly(data.from)} a {formatDateOnly(data.to)}.{' '}
              <span className="text-forest-600">
                Atualizado em {formatDateTime(data.generatedAt)}.
              </span>
            </>
          ) : (
            'Indicadores, produção e funil da corretora no período escolhido.'
          )
        }
        actions={
          <div className="scrollbar-none -mx-1 max-w-full overflow-x-auto px-1">
            <Segmented
              label="Período"
              value={period}
              onChange={setPeriod}
              options={DASHBOARD_PERIODS.map((value) => ({ value, label: PERIOD_SHORT[value] }))}
              className="[&_button]:px-4"
            />
          </div>
        }
      />

      {query.error && !data ? (
        <div className="rounded-panel border border-forest-900/5 bg-white shadow-card">
          <EmptyState
            icon="lucide:triangle-alert"
            title="Não foi possível carregar o dashboard"
            description={errorMessage(query.error)}
            action={
              <Button variant="secondary" icon="lucide:refresh-cw" onClick={() => query.refetch()}>
                Tentar de novo
              </Button>
            }
          />
        </div>
      ) : !data ? (
        <DashboardSkeleton />
      ) : (
        <div
          className={cn(
            'flex flex-col gap-6 transition-opacity duration-300',
            switching && 'pointer-events-none opacity-60',
          )}
          aria-busy={switching || undefined}
        >
          <KpiGrid kpis={data.kpis} periodLabel={periodLabel} />

          {data.financial && (
            <TotalsStrip
              flush
              title={`Financeiro · ${periodLabel}`}
              items={[
                {
                  label: 'Comissão recebida',
                  value: data.financial.commissionReceived,
                  hint: 'Liquidada no período',
                },
                {
                  label: 'A receber',
                  value: data.financial.commissionReceivable,
                  hint: 'Regulares pendentes',
                },
                {
                  label: 'Prevista',
                  value: data.financial.commissionExpected,
                  hint: 'Parcelas em aberto',
                },
                {
                  label: 'Repasses a pagar',
                  value: data.financial.splitsPayable,
                  hint: 'Liberados, estornos descontados',
                  highlight: true,
                },
              ]}
            />
          )}

          <div className="grid gap-6 xl:grid-cols-12">
            <ChartCard
              className="xl:col-span-8"
              title="Produção mensal"
              description="Prêmio líquido emitido e apólices por mês de emissão, nos últimos 12 meses."
              empty={!hasProduction}
              emptyText="Nenhuma apólice emitida nos últimos 12 meses."
            >
              <AreaChart
                label="Produção mensal: prêmio líquido emitido e apólices emitidas por mês"
                data={data.monthlyProduction}
                xKey="month"
                areas={['netPremium']}
                lines={['policies']}
                config={productionConfig}
                leftFormat="money"
              />
            </ChartCard>

            <ChartCard
              className="xl:col-span-4"
              title="Insights"
              description="Pontos que pedem atenção, gerados por regras da carteira."
              bodyClassName=""
            >
              <InsightsList insights={data.insights} />
            </ChartCard>
          </div>

          <div className="grid gap-6 xl:grid-cols-12">
            <ChartCard
              className="xl:col-span-7"
              title="Carteira por seguradora"
              description="Prêmio vigente: as 8 maiores e as demais em “Outras”."
              empty={data.premiumByInsurer.length === 0}
              emptyIcon="lucide:landmark"
              emptyText="Nenhuma apólice vigente."
            >
              <BarChart
                label="Prêmio vigente por seguradora"
                data={data.premiumByInsurer}
                categoryKey="name"
                series={['premium']}
                config={insurerConfig}
                orientation="horizontal"
                valueFormat="money"
                cellColor={(row) => (row.id === null ? seriesColor(3) : undefined)}
              />
            </ChartCard>

            <ChartCard
              className="xl:col-span-5"
              title="Carteira por ramo"
              description="Participação de cada ramo no prêmio vigente."
              empty={data.premiumByLine.length === 0}
              emptyIcon="lucide:layers"
              emptyText="Nenhuma apólice vigente."
            >
              <DonutChart
                label="Prêmio vigente por ramo"
                data={data.premiumByLine.map((share) => ({
                  key: share.id ?? 'others',
                  name: share.name,
                  value: share.premium,
                  percent: share.percent,
                }))}
                centerValue={formatMoney(data.kpis.activeNetPremium)}
                centerLabel="Prêmio vigente"
              />
            </ChartCard>
          </div>

          <div className="grid gap-6 xl:grid-cols-12">
            <ChartCard
              className="xl:col-span-5"
              title="Funil de negociações"
              description={`Negociações abertas por etapa e as ganhas · ${periodLabel.toLowerCase()}.`}
              empty={!hasFunnel}
              emptyIcon="lucide:kanban"
              emptyText="Nenhuma negociação aberta ou ganha no período."
              actions={
                <Link
                  href="/crm?view=kanban"
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  Abrir CRM
                </Link>
              }
            >
              <FunnelChart
                label="Funil de negociações por etapa"
                levels={data.dealFunnel.map((level) => ({
                  key: level.stageId,
                  name: level.name,
                  count: level.count,
                  amount: level.expectedPremium,
                  color: stageColor(level.color),
                  tag:
                    level.kind === 'WON' ? (
                      <Badge tone="emerald" className="ml-1">
                        Ganha
                      </Badge>
                    ) : undefined,
                }))}
              />
            </ChartCard>

            <ChartCard
              className="xl:col-span-7"
              title="Sinistros por status"
              description="Sinistros comunicados por mês, nos últimos 12 meses, pelo status atual."
              empty={claimSeries.length === 0}
              emptyIcon="lucide:siren"
              emptyText="Nenhum sinistro comunicado nos últimos 12 meses."
            >
              <BarChart
                label="Sinistros por mês e status"
                data={claimsRows}
                categoryKey="month"
                series={claimSeries}
                config={claimsConfig}
                stacked
              />
            </ChartCard>
          </div>

          {(showCommissions || showTop) && (
            <div className="grid gap-6 xl:grid-cols-12">
              {showCommissions && (
                <ChartCard
                  className={showTop ? 'xl:col-span-7' : 'xl:col-span-12'}
                  title="Comissões por mês"
                  description="Comissões recebidas (pela liquidação) e estornos (pela competência)."
                  empty={!hasCommissions}
                  emptyIcon="lucide:wallet"
                  emptyText="Nenhuma comissão recebida ou estornada nos últimos 12 meses."
                >
                  <BarChart
                    label="Comissões recebidas e estornos por mês"
                    data={data.commissionsByMonth ?? []}
                    categoryKey="month"
                    series={['received', 'reversals']}
                    config={commissionsConfig}
                    valueFormat="money"
                  />
                </ChartCard>
              )}
              {showTop && (
                <ChartCard
                  className={showCommissions ? 'xl:col-span-5' : 'xl:col-span-12'}
                  title="Top produtores"
                  description={`Prêmio emitido · ${periodLabel.toLowerCase()}.`}
                  empty={data.topProducers!.length === 0}
                  emptyIcon="lucide:user-round"
                  emptyText="Nenhuma apólice emitida por produtor no período."
                  bodyClassName=""
                >
                  <TopProducers producers={data.topProducers!} />
                </ChartCard>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
