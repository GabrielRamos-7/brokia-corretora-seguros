'use client';

// Visão geral da plataforma (PRD, seção 9.19): números de GET /admin/metrics, todos prontos da
// API. Corretoras em destaque (cartão forest-950 com a grade do DS), usuários, apólices vigentes,
// distribuição por plano e as filas do BullMQ (com atalho para o Bull Board).
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { PLANS, type AdminMetricsResponse } from '@brokia/shared';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { cn } from '@/lib/cn';
import { formatInt } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

const QUEUE_LABELS: Record<string, string> = {
  email: 'E-mails',
  ai: 'Inteligência artificial',
  reports: 'Relatórios',
  maintenance: 'Manutenção',
};

function Tile({
  label,
  value,
  hint,
  icon,
  href,
}: {
  label: string;
  value: number;
  hint?: string;
  icon: IconName;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="text-[10px] font-semibold tracking-widest text-forest-600 uppercase">
          {label}
        </span>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-forest-50 text-forest-700 transition-colors duration-300 group-hover:bg-forest-950 group-hover:text-emerald-400">
          <Icon name={icon} size={18} />
        </span>
      </div>
      <p className="font-display text-3xl font-light tracking-tight text-forest-950 tabular-nums md:text-4xl">
        {formatInt(value)}
      </p>
      {hint && <p className="text-xs leading-snug text-forest-600">{hint}</p>}
    </>
  );
  const classes =
    'group flex min-w-0 flex-col gap-3 rounded-tile border border-forest-900/5 bg-white p-5 shadow-card transition-all duration-500 ease-spectra';
  return href ? (
    <Link
      href={href}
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

function BrokeragesHighlight({ data }: { data: AdminMetricsResponse['brokerages'] }) {
  return (
    <Link
      href="/admin/brokerages"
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
          Corretoras
        </span>
        <Icon
          name="lucide:arrow-up-right"
          size={18}
          className="text-white/60 transition-colors group-hover:text-emerald-400"
        />
      </div>
      <div className="relative flex flex-wrap items-end justify-between gap-6">
        <p className="font-display text-5xl font-light tracking-tight tabular-nums md:text-6xl">
          {formatInt(data.total)}
        </p>
        <dl className="flex gap-6 text-sm">
          <div className="flex flex-col gap-1">
            <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
              Ativas
            </dt>
            <dd className="font-mono text-lg text-white">{formatInt(data.active)}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
              Suspensas
            </dt>
            <dd className="font-mono text-lg text-white">{formatInt(data.suspended)}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
              Novas em 30 dias
            </dt>
            <dd className="font-mono text-lg text-emerald-400">
              {formatInt(data.createdLast30Days)}
            </dd>
          </div>
        </dl>
      </div>
    </Link>
  );
}

function PlansCard({ byPlan, total }: { byPlan: Record<string, number>; total: number }) {
  return (
    <Card>
      <CardHeader title="Corretoras por plano" description="Só o Free está disponível no MVP." />
      <ul className="flex flex-col gap-5">
        {PLANS.map((plan) => {
          const count = byPlan[plan.code] ?? 0;
          const share = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <li key={plan.code} className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2 font-medium text-forest-950">
                  {plan.name}
                  {plan.badge && <Badge tone="forest">{plan.badge}</Badge>}
                </span>
                <span className="font-mono text-forest-800">
                  {formatInt(count)} <span className="text-forest-600">· {share}%</span>
                </span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-forest-100"
                role="meter"
                aria-label={`${plan.name}: ${share}% das corretoras`}
                aria-valuenow={share}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full bg-linear-to-r from-emerald-400 to-emerald-600 transition-[width] duration-700 ease-spectra"
                  style={{ width: `${share}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function QueuesCard({ queues }: { queues: AdminMetricsResponse['queues'] }) {
  return (
    <Card padding="none" className="overflow-hidden">
      <div className="p-6 pb-0 md:p-8 md:pb-0">
        <CardHeader
          title="Filas"
          description="Jobs do BullMQ por estado. Detalhes, repetições e falhas no Bull Board."
          actions={
            <a
              href="/api/admin/queues"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-xs font-bold tracking-widest text-emerald-700 uppercase transition-colors hover:text-emerald-800"
            >
              Abrir Bull Board
              <Icon name="lucide:external-link" size={14} />
            </a>
          }
        />
      </div>
      {queues === null ? (
        <div className="px-6 pb-8 md:px-8">
          <p className="flex items-start gap-3 rounded-2xl border border-warning-200 bg-warning-50 p-4 text-sm text-warning-800">
            <Icon name="lucide:triangle-alert" size={18} className="mt-0.5 shrink-0" />O Redis não
            respondeu: os contadores das filas estão indisponíveis agora.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-xl text-left text-sm">
            <thead>
              <tr className="border-y border-forest-900/5 bg-forest-50/60">
                {['Fila', 'Aguardando', 'Em execução', 'Agendados', 'Falhas', 'Concluídos'].map(
                  (h, i) => (
                    <th
                      key={h}
                      scope="col"
                      className={cn(
                        'px-6 py-3 text-[10px] font-semibold tracking-widest text-forest-600 uppercase md:px-8',
                        i > 0 && 'text-right',
                      )}
                    >
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-forest-900/5">
              {queues.map((q) => (
                <tr key={q.name} className="transition-colors hover:bg-forest-50">
                  <th scope="row" className="px-6 py-4 font-medium text-forest-950 md:px-8">
                    <span className="flex flex-col">
                      {QUEUE_LABELS[q.name] ?? q.name}
                      <span className="font-mono text-xs font-normal text-forest-600">
                        {q.name}
                      </span>
                    </span>
                  </th>
                  {[q.waiting, q.active, q.delayed].map((n, i) => (
                    <td key={i} className="px-6 py-4 text-right font-mono text-forest-800 md:px-8">
                      {formatInt(n)}
                    </td>
                  ))}
                  <td className="px-6 py-4 text-right md:px-8">
                    {q.failed > 0 ? (
                      <Badge tone="danger" dot>
                        {formatInt(q.failed)}
                      </Badge>
                    ) : (
                      <span className="font-mono text-forest-800">0</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right font-mono text-forest-800 md:px-8">
                    {formatInt(q.completed)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function OverviewSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando" className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-44 rounded-tile sm:col-span-2" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-36 rounded-tile" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-panel" />
    </div>
  );
}

export function AdminOverview() {
  const metrics = useQuery({
    queryKey: [RESOURCES.adminMetrics],
    queryFn: ({ signal }) => api<AdminMetricsResponse>('/admin/metrics', { signal }),
  });
  const m = metrics.data;

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Plataforma"
        title={
          <>
            Visão geral <span className="text-forest-800">da Brokia</span>
          </>
        }
        description="Corretoras, usuários e filas de processamento de toda a plataforma."
        actions={
          <Button
            variant="secondary"
            icon="lucide:refresh-cw"
            onClick={() => metrics.refetch()}
            loading={metrics.isFetching && !!m}
          >
            Atualizar
          </Button>
        }
      />

      {metrics.error && !m ? (
        <Card>
          <EmptyState
            icon="lucide:triangle-alert"
            title="Não foi possível carregar as métricas"
            description={errorMessage(metrics.error)}
            action={
              <Button variant="dark" icon="lucide:refresh-cw" onClick={() => metrics.refetch()}>
                Tentar de novo
              </Button>
            }
          />
        </Card>
      ) : !m ? (
        <OverviewSkeleton />
      ) : (
        <div className="flex flex-col gap-6">
          <section aria-label="Indicadores" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <BrokeragesHighlight data={m.brokerages} />
            <Tile
              label="Usuários"
              value={m.users.total}
              hint={`${formatInt(m.users.superadmins)} superadmin(s)`}
              icon="lucide:users"
              href="/admin/users"
            />
            <Tile
              label="Com sessão ativa"
              value={m.users.withActiveSession}
              hint="Ao menos uma sessão válida"
              icon="lucide:user-check"
            />
            <Tile
              label="Bloqueados"
              value={m.users.banned}
              hint="Bloqueio em vigor"
              icon="lucide:ban"
              href="/admin/users?banned=true"
            />
            <Tile
              label="Suspensas"
              value={m.brokerages.suspended}
              hint="Membros sem acesso"
              icon="solar:shield-warning-linear"
              href="/admin/brokerages?status=SUSPENDED"
            />
            <Tile
              label="Apólices vigentes"
              value={m.activePolicies}
              hint="Em todas as corretoras"
              icon="lucide:shield-check"
              href="/admin/entities?entity=policies&status=ACTIVE"
            />
            <Tile
              label="Novas corretoras"
              value={m.brokerages.createdLast30Days}
              hint="Nos últimos 30 dias"
              icon="lucide:trending-up"
            />
          </section>

          <div className="grid gap-6 2xl:grid-cols-[22rem_1fr]">
            <PlansCard byPlan={m.brokerages.byPlan} total={m.brokerages.total} />
            <QueuesCard queues={m.queues} />
          </div>
        </div>
      )}
    </div>
  );
}
