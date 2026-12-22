// KPIs do dashboard (PRD, seção 8.15): cada número vem pronto da API e leva à lista
// correspondente. O prêmio vigente é o destaque (cartão escuro forest-950 com a grade do DS).
import Link from 'next/link';
import type { DashboardKpis } from '@brokia/shared';
import { cn } from '@/lib/cn';
import { formatInt, formatMoney, formatPercent } from '@/lib/format';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { Skeleton } from '@/components/ui/skeleton';

interface Kpi {
  key: string;
  label: string;
  value: string;
  hint?: string;
  icon: IconName;
  href?: string;
}

function kpiItems(k: DashboardKpis, periodLabel: string): Kpi[] {
  return [
    {
      key: 'activePolicies',
      label: 'Apólices vigentes',
      value: formatInt(k.activePolicies),
      icon: 'lucide:shield-check',
      href: '/policies?status=ACTIVE',
    },
    {
      key: 'activeClients',
      label: 'Clientes ativos',
      value: formatInt(k.activeClients),
      icon: 'lucide:users',
      href: '/clients?status=ACTIVE',
    },
    {
      key: 'openProposals',
      label: 'Propostas abertas',
      value: formatInt(k.openProposals),
      hint: 'Enviadas, em análise e aprovadas',
      icon: 'lucide:file-pen-line',
      href: '/proposals',
    },
    {
      key: 'openClaims',
      label: 'Sinistros abertos',
      value: formatInt(k.openClaims),
      hint: 'Ainda sem desfecho',
      icon: 'lucide:siren',
      href: '/claims',
    },
    {
      key: 'renewalsNext30Days',
      label: 'Renovações em 30 dias',
      value: formatInt(k.renewalsNext30Days),
      hint: 'Pendentes ou em andamento',
      icon: 'lucide:repeat',
      href: '/renewals?due=30',
    },
    {
      key: 'conversionRate',
      label: 'Taxa de conversão',
      value: k.conversionRate === null ? '—' : formatPercent(k.conversionRate),
      hint:
        k.decidedProposals === 0
          ? `Nenhuma proposta decidida · ${periodLabel.toLowerCase()}`
          : `${formatInt(k.convertedProposals)} de ${formatInt(k.decidedProposals)} decididas · ${periodLabel.toLowerCase()}`,
      icon: 'lucide:chart-bar',
    },
  ];
}

function KpiTile({ kpi }: { kpi: Kpi }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="text-[10px] font-semibold tracking-widest text-forest-600 uppercase">
          {kpi.label}
        </span>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-forest-50 text-forest-700 transition-colors duration-300 group-hover:bg-forest-950 group-hover:text-emerald-400">
          <Icon name={kpi.icon} size={18} />
        </span>
      </div>
      <p className="font-display text-3xl font-light tracking-tight text-forest-950 tabular-nums md:text-4xl">
        {kpi.value}
      </p>
      {kpi.hint && <p className="text-xs leading-snug text-forest-600">{kpi.hint}</p>}
    </>
  );
  const classes =
    'group flex min-w-0 flex-col gap-3 rounded-tile border border-forest-900/5 bg-white p-5 shadow-card transition-all duration-500 ease-spectra';
  return kpi.href ? (
    <Link
      href={kpi.href}
      className={cn(
        classes,
        'hover:-translate-y-1 hover:border-emerald-500/20 hover:shadow-xl hover:shadow-forest-900/10',
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}

export function KpiGrid({ kpis, periodLabel }: { kpis: DashboardKpis; periodLabel: string }) {
  return (
    <section aria-label="Indicadores" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Link
        href="/policies?status=ACTIVE"
        className="group relative flex min-w-0 flex-col justify-between gap-6 overflow-hidden rounded-tile bg-forest-950 p-6 text-white transition-all duration-500 ease-spectra hover:-translate-y-1 hover:shadow-xl hover:shadow-forest-950/20 sm:col-span-2"
      >
        <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-emerald-500/20 blur-[90px]"
        />
        <div className="relative flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 text-[10px] font-semibold tracking-widest text-emerald-400 uppercase">
            <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
            Prêmio líquido vigente
          </span>
          <Icon
            name="lucide:arrow-up-right"
            size={18}
            className="text-forest-300 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-emerald-400"
          />
        </div>
        <div className="relative">
          <p className="font-display text-4xl font-light tracking-tight tabular-nums md:text-5xl">
            {formatMoney(kpis.activeNetPremium)}
          </p>
          <p className="mt-2 text-sm text-forest-300">
            Soma das {formatInt(kpis.activePolicies)} apólices vigentes, com endossos emitidos.
          </p>
        </div>
      </Link>
      {kpiItems(kpis, periodLabel).map((kpi) => (
        <KpiTile key={kpi.key} kpi={kpi} />
      ))}
    </section>
  );
}

export function KpiGridSkeleton() {
  return (
    <div aria-hidden className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Skeleton className="h-44 rounded-tile sm:col-span-2" />
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-36 rounded-tile" />
      ))}
    </div>
  );
}
