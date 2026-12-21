// Página inicial provisória (a landing completa, com planos e perguntas frequentes, é da Sprint 22).
// Segue a visão "Overview" do DS: chão claro com brilhos em CSS (sem WebGL) e linhas de grade,
// título display em três linhas, e uma faixa escura com cartões de processo.
import type { Metadata } from 'next';
import Link from 'next/link';
import { Brand } from '@/components/layout/brand';
import { ButtonLink } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/badge';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';

export const metadata: Metadata = {
  title: { absolute: 'Brokia — gestão inteligente para corretoras de seguros' },
};

const FEATURES: Array<{ icon: IconName; title: string; text: string; phase: string }> = [
  {
    icon: 'lucide:shield-check',
    title: 'Da proposta à apólice',
    text: 'Clientes, itens cobertos, propostas, apólices e parcelas no mesmo fluxo, com cálculo vindo do servidor.',
    phase: 'Carteira',
  },
  {
    icon: 'lucide:repeat',
    title: 'Renovações no radar',
    text: 'Varredura diária de vencimentos e avisos com 60 dias de antecedência para ninguém perder prazo.',
    phase: 'Renovações',
  },
  {
    icon: 'lucide:wallet',
    title: 'Comissões rastreáveis',
    text: 'Comissão gerada a cada parcela paga, percentuais congelados e repasses para agentes e produtores.',
    phase: 'Financeiro',
  },
];

function HeroGround() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-linear-to-b from-forest-50 via-forest-100/60 to-forest-50" />
      <div className="absolute -top-32 right-[-10%] size-160 rounded-full bg-emerald-200/40 blur-[120px]" />
      <div className="absolute top-1/3 -left-40 size-128 rounded-full bg-forest-200/50 blur-[120px]" />
      <div className="mx-auto grid h-full max-w-400 grid-cols-12 gap-4 px-6 opacity-[0.08] md:px-12">
        {[1, 3, 5, 7, 9, 11].map((col) => (
          <div
            key={col}
            className={`h-full border-l border-forest-950 ${col === 1 ? '' : 'hidden md:block'}`}
            style={{ gridColumnStart: col }}
          />
        ))}
        <div className="col-end-13 h-full border-r border-forest-950" />
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <section className="relative isolate flex min-h-[92dvh] flex-col">
        <HeroGround />
        <header className="mx-auto flex w-full max-w-400 items-center justify-between px-6 py-6 md:px-12">
          <Brand />
          <nav className="flex items-center gap-6 text-xs font-medium tracking-wide md:gap-8">
            <Link
              href="/login"
              className="text-forest-800 uppercase transition-colors hover:text-forest-950"
            >
              Entrar
            </Link>
            <Link
              href="/signup"
              className="rounded-full border border-white/10 bg-forest-950 px-6 py-2.5 text-[11px] font-semibold tracking-wider text-white uppercase transition-all hover:bg-emerald-600"
            >
              Criar conta
            </Link>
          </nav>
        </header>

        <div className="mx-auto flex w-full max-w-400 flex-1 flex-col justify-center gap-10 px-6 pt-10 pb-20 md:px-12">
          <Eyebrow>Gestão para corretoras de seguros</Eyebrow>
          <h1 className="text-5xl leading-[0.9] tracking-tighter text-forest-950 md:text-7xl xl:text-8xl">
            <span className="block font-display font-light">SUA CORRETORA</span>
            <span className="ml-2 block font-display font-light text-forest-800 md:ml-4">
              EM ORDEM,
            </span>
            <span className="block font-display font-light">
              DO CLIENTE <span className="text-emerald-600">AO REPASSE.</span>
            </span>
          </h1>
          <p className="max-w-xl text-base tracking-wide text-forest-800/80 md:text-lg">
            Clientes, apólices, renovações, comissões, CRM e IA em um só lugar. Comece no plano
            Free, sem cartão de crédito, em menos de três minutos.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <ButtonLink href="/signup" size="lg" iconRight="lucide:send" className="rounded-full">
              Cadastrar minha corretora
            </ButtonLink>
            <ButtonLink href="/login" variant="secondary" size="lg" iconRight="lucide:arrow-right">
              Já tenho conta
            </ButtonLink>
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-forest-950 py-24">
        <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0" />
        <div
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 size-200 -translate-1/2 rounded-full bg-emerald-900/20 blur-[120px]"
        />
        <div className="relative mx-auto max-w-400 px-6 md:px-12">
          <div className="mb-16 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="flex flex-col gap-4">
              <Eyebrow dark>O que muda no dia a dia</Eyebrow>
              <h2 className="font-display text-4xl leading-tight font-light tracking-tighter text-forest-50 md:text-5xl">
                Menos planilha, <span className="text-emerald-500">mais carteira.</span>
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-forest-300 md:text-base">
              Cada corretora tem seus dados isolados, cada usuário vê o que o seu papel permite e
              tudo o que é pesado roda em segundo plano.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="group flex flex-col rounded-3xl border border-white/5 bg-forest-900/20 p-8 transition-all duration-500 hover:border-emerald-500/30 hover:bg-forest-900/40"
              >
                <div className="mb-6 flex size-12 items-center justify-center rounded-full bg-white/5 text-forest-200 transition-colors duration-300 group-hover:bg-emerald-500/20 group-hover:text-emerald-400">
                  <Icon name={feature.icon} size={24} />
                </div>
                <h3 className="mb-3 text-xl font-semibold tracking-tight text-forest-100">
                  {feature.title}
                </h3>
                <p className="mb-6 text-sm leading-relaxed text-forest-300">{feature.text}</p>
                <div className="mt-auto h-px w-full bg-white/5" />
                <div className="mt-4 flex items-center justify-between">
                  <span className="text-xs font-bold tracking-widest text-forest-300 uppercase transition-colors group-hover:text-emerald-400">
                    {feature.phase}
                  </span>
                  <Icon
                    name="lucide:arrow-right"
                    size={16}
                    className="text-forest-700 opacity-0 transition-all group-hover:text-emerald-500 group-hover:opacity-100"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="bg-forest-50 px-6 py-10 md:px-12">
        <div className="mx-auto flex max-w-400 flex-col items-center justify-between gap-4 text-xs font-medium text-forest-600 md:flex-row">
          <Brand />
          <p>© Brokia. Todos os direitos reservados.</p>
        </div>
      </footer>
    </div>
  );
}
