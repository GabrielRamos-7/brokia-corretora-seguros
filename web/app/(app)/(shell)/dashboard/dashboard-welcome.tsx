'use client';

// Início da área logada. Os indicadores da carteira chegam com o módulo de dashboard; por ora,
// boas-vindas com a corretora ativa e o que já está disponível.
import Link from 'next/link';
import { ROLE_LABELS } from '@brokia/shared';
import { Badge } from '@/components/ui/badge';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { PageHeader } from '@/components/layout/page-header';
import { useMeData } from '@/hooks/use-me';
import { useUnreadCount } from '@/hooks/use-notifications';
import { firstName } from '@/lib/format';

const PLAN_LABELS = { FREE: 'Free', PRO: 'Pro', ENTERPRISE: 'Enterprise' } as const;

const UPCOMING: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'solar:users-group-rounded-linear',
    title: 'Clientes e CRM',
    text: 'Cadastro de clientes, funil de negociações e histórico de contatos.',
  },
  {
    icon: 'solar:document-text-linear',
    title: 'Propostas e apólices',
    text: 'Da proposta à apólice emitida, com endossos, sinistros e renovações.',
  },
  {
    icon: 'solar:wallet-money-linear',
    title: 'Comissões',
    text: 'Previsto e recebido por seguradora, com repasses a agentes e produtores.',
  },
];

function ShortcutCard({
  href,
  icon,
  title,
  text,
  aside,
}: {
  href: string;
  icon: IconName;
  title: string;
  text: string;
  aside?: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group relative flex flex-col gap-5 rounded-panel border border-forest-900/5 bg-white p-6 shadow-card transition-all duration-500 ease-spectra hover:-translate-y-1 hover:border-emerald-500/20 hover:shadow-xl hover:shadow-forest-900/10 md:p-8"
    >
      <div className="flex items-start justify-between gap-4">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-forest-50 text-forest-700 transition-colors duration-300 group-hover:bg-forest-950 group-hover:text-emerald-400">
          <Icon name={icon} size={24} />
        </span>
        {aside}
      </div>
      <div>
        <h3 className="font-display text-xl font-light tracking-tight text-forest-950">{title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-forest-700">{text}</p>
      </div>
      <span className="mt-auto inline-flex items-center gap-2 text-sm font-semibold text-emerald-700">
        Abrir
        <Icon
          name="lucide:arrow-right"
          size={16}
          className="transition-transform duration-300 group-hover:translate-x-1"
        />
      </span>
    </Link>
  );
}

export function DashboardWelcome() {
  const me = useMeData();
  const unread = useUnreadCount();
  const count = unread.data?.count ?? 0;
  const brokerage = me.brokerage;

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Visão geral"
        title={
          <>
            Olá, {firstName(me.user.name)}.{' '}
            <span className="text-forest-800">Bom trabalho hoje.</span>
          </>
        }
        description="Este é o ponto de partida da sua corretora na Brokia."
      />

      <section className="relative overflow-hidden rounded-card bg-forest-950 p-8 text-white md:p-12">
        <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 -right-24 size-128 rounded-full bg-emerald-500/15 blur-[120px]"
        />
        <div className="relative grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 backdrop-blur-sm">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
              <span className="text-[11px] font-medium tracking-widest text-emerald-200 uppercase">
                Corretora ativa
              </span>
            </div>
            <h2 className="mt-6 font-display text-4xl leading-[1.05] font-light tracking-tight md:text-5xl">
              {brokerage?.name}
            </h2>
            <p className="mt-3 text-base text-white/70">{brokerage?.legalName}</p>
          </div>
          <dl className="grid grid-cols-2 gap-3">
            {[
              { label: 'Seu papel', value: me.role ? ROLE_LABELS[me.role] : '—' },
              { label: 'Plano', value: brokerage ? PLAN_LABELS[brokerage.plan] : '—' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-tile border border-white/10 bg-white/5 p-5 backdrop-blur-md"
              >
                <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                  {item.label}
                </dt>
                <dd className="mt-2 font-display text-2xl font-light text-white">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <ShortcutCard
          href="/notifications"
          icon="solar:bell-linear"
          title="Notificações"
          text="Avisos da corretora, convites aceitos e relatórios prontos."
          aside={
            count > 0 ? (
              <Badge tone="emerald" dot pulse>
                {count} não {count === 1 ? 'lida' : 'lidas'}
              </Badge>
            ) : (
              <Badge tone="forest">Em dia</Badge>
            )
          }
        />
        <ShortcutCard
          href="/profile"
          icon="solar:user-linear"
          title="Meu perfil"
          text="Seu nome, e-mail de acesso e troca de senha."
        />
      </div>

      <section className="mt-12">
        <div className="mb-6 flex items-center gap-3">
          <span className="h-px w-8 bg-forest-900/30" />
          <h2 className="text-xs font-semibold tracking-widest text-forest-700 uppercase">
            Chegando à plataforma
          </h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {UPCOMING.map((item) => (
            <article
              key={item.title}
              className="relative rounded-tile border border-dashed border-forest-900/15 bg-white/50 p-6"
            >
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-xl bg-white text-forest-600 shadow-sm shadow-forest-900/5">
                  <Icon name={item.icon} size={20} />
                </span>
              </div>
              <h3 className="mt-5 text-base font-semibold text-forest-950">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-forest-700">{item.text}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
