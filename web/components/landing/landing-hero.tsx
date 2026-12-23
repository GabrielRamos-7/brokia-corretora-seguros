// Hero da landing (visão "Overview" do DS): chão claro com brilhos desfocados em CSS (a cena WebGL
// do DS é substituída por esta versão estática), linhas de grade, título display em três linhas,
// cartão de vidro com a prévia do produto e, no rodapé do hero, os cartões escuros de vidro.
import Link from 'next/link';
import { Brand } from '@/components/layout/brand';
import { ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { GridLines, SectionLabel } from './section-label';

const NAV = [
  { href: '#como-funciona', label: 'Como funciona' },
  { href: '#recursos', label: 'Recursos' },
  { href: '#planos', label: 'Planos' },
  { href: '#perguntas', label: 'Perguntas' },
];

function HeroGround() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-linear-to-b from-forest-50 via-forest-100/60 to-forest-50" />
      <div className="absolute -top-32 right-[-10%] size-160 rounded-full bg-emerald-200/40 blur-[120px]" />
      <div className="absolute top-1/3 -left-40 size-128 rounded-full bg-forest-200/50 blur-[120px]" />
      <div className="absolute right-1/4 bottom-0 size-96 rounded-full bg-emerald-100/60 blur-[100px]" />
      <GridLines />
    </div>
  );
}

export function LandingHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-forest-900/5 bg-forest-50/70 backdrop-blur-xl">
      <div className="mx-auto flex h-18 w-full max-w-400 items-center justify-between gap-6 px-6 md:px-12">
        <Brand />
        <nav aria-label="Seções" className="hidden items-center gap-10 lg:flex">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium tracking-wide text-forest-800 uppercase transition-colors duration-200 hover:text-forest-950"
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-5 md:gap-8">
          <Link
            href="/login"
            className="text-xs font-medium tracking-wide text-forest-800 uppercase transition-colors hover:text-forest-950"
          >
            Entrar
          </Link>
          <Link
            href="/signup"
            className="rounded-full border border-white/10 bg-forest-950 px-5 py-2.5 text-[11px] font-semibold tracking-wider text-white uppercase transition-all duration-300 hover:bg-emerald-600 md:px-6"
          >
            Criar conta
          </Link>
        </div>
      </div>
    </header>
  );
}

/** Prévia ilustrativa do painel (sem dados reais): cartão de vidro do DS. */
function ProductPreview() {
  const rows = [
    { client: 'Marina Duarte', line: 'Automóvel', days: '12 dias', tone: 'warning' },
    { client: 'Grupo Litoral Ltda.', line: 'Empresarial', days: '27 dias', tone: 'forest' },
    { client: 'Rafael Nogueira', line: 'Residencial', days: '41 dias', tone: 'forest' },
  ] as const;
  return (
    <figure
      aria-label="Ilustração do painel da Brokia com indicadores e renovações próximas"
      className="relative w-full max-w-2xl overflow-hidden rounded-panel border border-white/40 bg-white/60 p-4 shadow-2xl shadow-forest-900/5 backdrop-blur-md transition-transform duration-700 hover:scale-[1.01] md:p-6"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 px-2">
        <div className="flex gap-2">
          {(['lucide:layout-dashboard', 'lucide:bell'] as const).map((icon) => (
            <span
              key={icon}
              className="flex size-8 items-center justify-center rounded-full border border-forest-100 bg-forest-50 text-forest-600"
            >
              <Icon name={icon} size={16} />
            </span>
          ))}
        </div>
        <span className="rounded bg-forest-50 px-2 py-1 font-mono text-xs font-bold text-forest-600">
          PAINEL
        </span>
      </div>

      <div className="relative overflow-hidden rounded-2xl bg-forest-950 p-5 text-white md:p-6">
        <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-20 -right-10 size-64 rounded-full bg-emerald-500/20 blur-[80px]"
        />
        <div className="relative grid grid-cols-3 gap-3">
          {[
            { label: 'Vigentes', value: '1.284' },
            { label: 'Renovações', value: '37' },
            { label: 'Conversão', value: '42%' },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                {kpi.label}
              </p>
              <p className="mt-1 font-display text-2xl font-light tracking-tight tabular-nums md:text-3xl">
                {kpi.value}
              </p>
            </div>
          ))}
        </div>
        <div className="relative mt-4 rounded-xl border border-white/10 bg-white/5">
          <p className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3 text-[10px] font-semibold tracking-widest text-emerald-400 uppercase">
            <span className="flex items-center gap-2">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
              Vencem nos próximos 60 dias
            </span>
            <span className="hidden font-medium text-forest-300 sm:inline">Ao vivo</span>
          </p>
          <ul className="divide-y divide-white/5">
            {rows.map((row) => (
              <li key={row.client} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm text-white">{row.client}</span>
                  <span className="text-xs text-forest-300">{row.line}</span>
                </span>
                <span
                  className={
                    row.tone === 'warning'
                      ? 'rounded-md border border-warning-200/40 bg-warning-50/10 px-2 py-0.5 font-mono text-[11px] text-warning-200'
                      : 'rounded-md border border-white/10 px-2 py-0.5 font-mono text-[11px] text-forest-200'
                  }
                >
                  {row.days}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </figure>
  );
}

export function LandingHero() {
  return (
    <section className="relative isolate">
      <HeroGround />
      <div className="mx-auto flex w-full max-w-400 flex-col gap-12 px-6 pt-12 pb-16 md:px-12 md:pt-20 md:pb-24">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-8">
          <div className="flex flex-col gap-8 lg:col-span-6">
            <div>
              <SectionLabel className="mb-6 opacity-90">
                Gestão para corretoras de seguros
              </SectionLabel>
              <h1 className="text-5xl leading-[0.9] tracking-tighter text-forest-950 md:text-7xl lg:text-6xl xl:text-7xl 2xl:text-8xl">
                <span className="block font-display font-light">SUA CORRETORA</span>
                <span className="ml-2 block font-display font-light text-forest-800 md:ml-4">
                  EM ORDEM,
                </span>
                <span className="block font-display font-light">
                  DO CLIENTE <span className="text-emerald-700">AO REPASSE.</span>
                </span>
              </h1>
            </div>
            <p className="max-w-lg text-base tracking-wide text-forest-800 md:text-lg">
              Clientes, propostas, apólices, renovações, comissões, CRM e IA em um só lugar.
              Cadastre sua corretora no plano Free, sem cartão de crédito, em poucos minutos.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <ButtonLink href="/signup" size="lg" iconRight="lucide:send" className="rounded-full">
                Cadastrar minha corretora
              </ButtonLink>
              <ButtonLink
                href="/login"
                variant="secondary"
                size="lg"
                iconRight="lucide:arrow-right"
              >
                Já tenho conta
              </ButtonLink>
            </div>
          </div>
          <div className="flex justify-end lg:col-span-6">
            <ProductPreview />
          </div>
        </div>

        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          <Link
            href="/signup"
            className="group relative flex items-center justify-between overflow-hidden rounded-panel border border-white/10 bg-forest-950/80 p-6 text-white shadow-2xl shadow-forest-950/20 backdrop-blur-2xl transition-all duration-300 hover:-translate-y-1 md:p-8 lg:col-span-5"
          >
            <div className="relative z-10 max-w-[70%]">
              <div className="mb-3 flex items-center gap-2 opacity-70">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                <span className="h-px w-4 bg-white/30" />
              </div>
              <h2 className="mb-2 font-display text-xl leading-snug font-light tracking-tight md:text-2xl">
                Cadastro em três passos.
              </h2>
              <p className="mb-6 text-xs font-light text-forest-300">
                Você, a corretora e o plano. O resto vem depois.
              </p>
              <span className="flex size-8 items-center justify-center rounded-full border border-white/20 bg-white/5 transition-colors group-hover:border-emerald-500/50 group-hover:bg-emerald-500/20 group-hover:text-emerald-400">
                <Icon name="lucide:arrow-up-right" size={16} />
              </span>
            </div>
            <div
              aria-hidden
              className="absolute -right-6 -bottom-6 flex size-40 items-center justify-center rounded-tl-panel border-4 border-white/5 bg-emerald-500/10 text-emerald-400"
            >
              <Icon name="solar:buildings-2-linear" size={64} />
            </div>
          </Link>

          <div className="hidden lg:col-span-1 lg:block" />

          <div className="flex flex-col items-start justify-between gap-8 rounded-panel border border-white/10 bg-forest-950/80 p-6 shadow-2xl shadow-forest-950/20 backdrop-blur-2xl transition-colors duration-300 hover:border-emerald-500/20 md:flex-row md:items-end md:p-8 lg:col-span-6">
            <div className="flex flex-col gap-3">
              <div className="flex -space-x-3" aria-hidden>
                {(['lucide:users', 'lucide:shield-check', 'lucide:wallet'] as IconName[]).map(
                  (icon) => (
                    <span
                      key={icon}
                      className="flex size-10 items-center justify-center rounded-full border-2 border-forest-950 bg-forest-800 text-emerald-400"
                    >
                      <Icon name={icon} size={16} />
                    </span>
                  ),
                )}
              </div>
              <p>
                <span className="block font-display text-4xl font-light tracking-tight text-white">
                  R$ 0<span className="text-2xl text-forest-300">/mês</span>
                </span>
                <span className="text-xs font-medium tracking-wide text-forest-300 uppercase">
                  Plano Free
                </span>
              </p>
            </div>
            <div className="max-w-xs md:text-right">
              <p className="text-lg leading-snug font-medium tracking-tight text-white md:text-xl">
                TODOS OS MÓDULOS <span className="text-forest-300">&nbsp;SEM CARTÃO</span>
              </p>
              <a
                href="#planos"
                className="mt-4 inline-block border-b border-white/20 pb-0.5 text-xs font-bold tracking-widest text-forest-200 uppercase transition-colors hover:border-emerald-400 hover:text-emerald-400"
              >
                Ver os planos
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
