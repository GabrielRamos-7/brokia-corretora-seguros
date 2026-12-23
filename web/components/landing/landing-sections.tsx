// Seções do meio da landing (visão "Overview" do DS): faixa escura de processo ("como funciona"),
// grade clara de recursos com cartão de chamada e a faixa escura com o marquee dos módulos.
import Link from 'next/link';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { GridLines, SectionLabel } from './section-label';

const STEPS: Array<{ icon: IconName; tag: string; title: string; text: string }> = [
  {
    icon: 'solar:buildings-2-linear',
    tag: 'Cadastro',
    title: 'Cadastre a corretora',
    text: 'Seus dados, o CNPJ da corretora e o plano Free. Confirme o e-mail e convide a equipe com o papel certo para cada pessoa.',
  },
  {
    icon: 'lucide:file-pen-line',
    tag: 'Carteira',
    title: 'Monte a carteira',
    text: 'Clientes e itens cobertos, propostas com o cálculo feito no servidor e apólices geradas a partir da proposta aprovada, com as parcelas prontas.',
  },
  {
    icon: 'lucide:repeat',
    tag: 'Renovação',
    title: 'Acompanhe e renove',
    text: 'Avisos de renovação com 60 dias de antecedência, comissões geradas a cada parcela paga e um dashboard que mostra o que precisa de atenção.',
  },
];

export function ProcessBand() {
  return (
    <section
      id="como-funciona"
      aria-labelledby="como-funciona-titulo"
      className="relative scroll-mt-18 overflow-hidden bg-forest-950 py-24 md:py-32"
    >
      <GridLines dark />
      <div className="relative z-10 mx-auto max-w-400 px-6 md:px-12">
        <div className="mb-16 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <SectionLabel dark className="mb-4">
              Como funciona
            </SectionLabel>
            <h2
              id="como-funciona-titulo"
              className="font-display text-4xl leading-tight font-light tracking-tighter text-forest-50 md:text-5xl"
            >
              Do cadastro à <span className="text-emerald-400">renovação</span>
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-forest-300 md:text-base">
            Cada corretora tem os próprios dados, isolados das demais. Cada pessoa vê o que o seu
            papel permite, e o trabalho pesado roda em segundo plano.
          </p>
        </div>
        <ol className="grid grid-cols-1 gap-8 md:grid-cols-3">
          {STEPS.map((step) => (
            <li
              key={step.title}
              className="group flex flex-col rounded-3xl border border-white/5 bg-forest-900/20 p-8 transition-all duration-500 hover:border-emerald-500/30 hover:bg-forest-900/40"
            >
              <span className="mb-6 flex size-12 items-center justify-center rounded-full bg-white/5 text-forest-200 transition-colors duration-300 group-hover:bg-emerald-500/20 group-hover:text-emerald-400">
                <Icon name={step.icon} size={24} />
              </span>
              <h3 className="mb-3 text-xl font-semibold tracking-tight text-forest-100">
                {step.title}
              </h3>
              <p className="mb-6 text-sm leading-relaxed text-forest-300">{step.text}</p>
              <span aria-hidden className="mt-auto h-px w-full bg-white/5" />
              <span className="mt-4 flex items-center justify-between">
                <span className="text-xs font-bold tracking-widest text-forest-300 uppercase transition-colors group-hover:text-emerald-400">
                  {step.tag}
                </span>
                <Icon
                  name="lucide:arrow-right"
                  size={16}
                  className="text-forest-300 opacity-0 transition-all group-hover:text-emerald-400 group-hover:opacity-100"
                />
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const FEATURES: Array<{ icon: IconName; title: string; text: string }> = [
  {
    icon: 'lucide:users',
    title: 'Clientes e itens cobertos',
    text: 'Pessoas físicas e jurídicas, veículos, imóveis e vidas, com histórico completo de cada cliente.',
  },
  {
    icon: 'lucide:shield-check',
    title: 'Propostas e apólices',
    text: 'Da cotação à emissão, com endossos, sinistros, parcelas e anexos no mesmo registro.',
  },
  {
    icon: 'lucide:wallet',
    title: 'Comissões e repasses',
    text: 'Comissão gerada a cada parcela paga, percentuais congelados na emissão e repasses para agentes e produtores.',
  },
  {
    icon: 'lucide:kanban',
    title: 'CRM com funil',
    text: 'Negociações em quadro Kanban, atividades e etapas configuráveis para não perder oportunidade.',
  },
  {
    icon: 'lucide:sparkles',
    title: 'IA que resume e responde',
    text: 'Resumos de clientes e apólices e um chat que consulta os dados da corretora, só em modo leitura.',
  },
  {
    icon: 'lucide:chart-bar',
    title: 'Dashboard e relatórios',
    text: 'Indicadores da carteira, produção por produtor e exportações em planilha geradas em segundo plano.',
  },
];

export function FeaturesGrid() {
  return (
    <section
      id="recursos"
      aria-labelledby="recursos-titulo"
      className="relative scroll-mt-18 bg-forest-50 py-24 md:py-32"
    >
      <div className="mx-auto max-w-400 px-6 md:px-12">
        <div className="mb-16 grid grid-cols-1 items-end gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <SectionLabel className="mb-6">Recursos</SectionLabel>
            <h2
              id="recursos-titulo"
              className="font-display text-4xl leading-[0.95] font-light tracking-tighter text-balance text-forest-950 md:text-5xl lg:text-6xl"
            >
              Tudo o que a corretora usa, <span className="text-emerald-700">num lugar só</span>
            </h2>
          </div>
          <p className="max-w-md text-base leading-relaxed text-forest-700 lg:col-span-5 lg:justify-self-end">
            Menos planilha e menos troca de sistema. Cada módulo conversa com os outros: a proposta
            vira apólice, a parcela paga vira comissão, a apólice perto do fim vira renovação.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <article
              key={feature.title}
              className="group flex flex-col gap-4 rounded-panel border border-forest-900/5 bg-white p-7 shadow-card transition-all duration-500 ease-spectra hover:-translate-y-1 hover:border-emerald-500/20 hover:shadow-xl hover:shadow-forest-900/10"
            >
              <span className="flex size-12 items-center justify-center rounded-2xl bg-forest-50 text-forest-700 transition-colors duration-300 group-hover:bg-forest-950 group-hover:text-emerald-400">
                <Icon name={feature.icon} size={22} />
              </span>
              <h3 className="font-display text-xl font-normal tracking-tight text-forest-950">
                {feature.title}
              </h3>
              <p className="text-sm leading-relaxed text-forest-700">{feature.text}</p>
            </article>
          ))}
          <Link
            href="/signup"
            className="group relative flex flex-col justify-between gap-8 overflow-hidden rounded-panel bg-forest-950 p-7 text-white transition-all duration-500 ease-spectra hover:-translate-y-1 hover:shadow-xl hover:shadow-forest-950/20 sm:col-span-2"
          >
            <span
              aria-hidden
              className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-emerald-500/20 blur-[90px]"
            />
            <span className="relative inline-flex items-center gap-2 text-[10px] font-semibold tracking-widest text-emerald-400 uppercase">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
              Segurança por padrão
            </span>
            <span className="relative flex flex-col gap-3">
              <span className="font-display text-2xl leading-snug font-light tracking-tight md:text-3xl">
                Dados isolados por corretora, permissões por papel e auditoria de cada ação.
              </span>
              <span className="inline-flex items-center gap-2 text-xs font-bold tracking-widest text-forest-200 uppercase transition-colors group-hover:text-emerald-400">
                Começar agora
                <Icon
                  name="lucide:arrow-right"
                  size={16}
                  className="transition-transform group-hover:translate-x-1"
                />
              </span>
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}

const MODULES = [
  'Clientes',
  'Itens cobertos',
  'Propostas',
  'Apólices',
  'Parcelas',
  'Endossos',
  'Sinistros',
  'Renovações',
  'Comissões',
  'Repasses',
  'CRM',
  'Relatórios',
  'Resumos de IA',
  'Chat com IA',
  'Auditoria',
];

/** Faixa escura com o marquee dos módulos (o DS só usa marquee na landing). */
export function ModulesMarquee() {
  const row = (hidden?: boolean) => (
    <ul aria-hidden={hidden} className="flex shrink-0 items-center gap-4 pr-4">
      {MODULES.map((name) => (
        <li
          key={name}
          className="flex items-center gap-3 rounded-full border border-white/10 bg-white/5 px-5 py-2.5 text-sm whitespace-nowrap text-forest-200"
        >
          <span className="size-1.5 rounded-full bg-emerald-400" />
          {name}
        </li>
      ))}
    </ul>
  );
  return (
    <section
      aria-label="Módulos da Brokia"
      className="relative overflow-hidden bg-forest-950 py-10"
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-linear-to-r from-forest-950 to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-linear-to-l from-forest-950 to-transparent" />
      <div className="animate-marquee flex w-max motion-reduce:animate-none">
        {row()}
        {row(true)}
      </div>
    </section>
  );
}
