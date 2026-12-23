// Planos (visão "Overview" do DS: pricing escuro com cartão em destaque). Só o Free está
// disponível (D-47): é o cartão em destaque e leva ao cadastro; Pro e Enterprise aparecem com o
// selo "Em breve" e o botão desabilitado. Os dados vêm de GET /plans (ver plans-data.ts).
import Link from 'next/link';
import type { PlanResponse } from '@brokia/shared';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { GridLines } from './section-label';

const PLAN_ICONS: Record<PlanResponse['code'], IconName> = {
  FREE: 'solar:user-linear',
  PRO: 'solar:crown-star-linear',
  ENTERPRISE: 'solar:buildings-2-linear',
};

const PLAN_TAGLINES: Record<PlanResponse['code'], string> = {
  FREE: 'Para começar hoje',
  PRO: 'Para crescer',
  ENTERPRISE: 'Para grandes operações',
};

const PLAN_TEXT: Record<PlanResponse['code'], string> = {
  FREE: 'Todos os módulos liberados durante o MVP, sem cartão de crédito e sem prazo para acabar.',
  PRO: 'Mais suporte e relatórios avançados para corretoras com equipe maior.',
  ENTERPRISE: 'Acordo de nível de serviço e integrações para operações com muitas filiais.',
};

/** "R$ 149/mês" → valor e período separados, como no cartão do DS. */
function splitPrice(label: string): { value: string; period: string | null } {
  const [value, period] = label.split('/');
  return { value: (value ?? label).trim(), period: period ? `/${period.trim()}` : null };
}

function PlanCard({ plan }: { plan: PlanResponse }) {
  const featured = plan.enabled;
  const price = splitPrice(plan.priceLabel);
  return (
    <article
      aria-labelledby={`plano-${plan.code}`}
      className={cn(
        'relative flex h-full flex-col transition-all duration-500',
        featured
          ? 'z-10 rounded-card border border-emerald-500/30 bg-linear-to-b from-forest-900/80 to-forest-950/80 p-8 shadow-2xl shadow-emerald-900/20 backdrop-blur-xl hover:border-emerald-400/50 md:p-12 lg:-translate-y-6'
          : 'rounded-panel border border-white/5 bg-forest-900/20 p-8 backdrop-blur-md md:p-10',
      )}
    >
      {featured && (
        <span className="absolute top-0 left-1/2 -translate-1/2 rounded-full bg-emerald-500 px-4 py-1.5 text-[10px] font-bold tracking-widest whitespace-nowrap text-emerald-950 uppercase shadow-lg shadow-emerald-500/20">
          Disponível agora
        </span>
      )}
      <div className="mb-8 flex items-start">
        <span
          className={cn(
            'flex items-center justify-center rounded-2xl border',
            featured
              ? 'size-14 border-emerald-500/30 bg-linear-to-br from-emerald-500/20 to-emerald-900/20 text-emerald-400'
              : 'size-12 border-white/5 bg-forest-800/50 text-forest-300',
          )}
        >
          <Icon name={PLAN_ICONS[plan.code]} size={featured ? 28 : 24} />
        </span>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span
          className={cn(
            'rounded-md border px-2 py-0.5 text-xs font-medium tracking-widest uppercase',
            featured
              ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'
              : 'border-emerald-500/20 bg-emerald-500/5 text-emerald-400',
          )}
        >
          {PLAN_TAGLINES[plan.code]}
        </span>
        {plan.badge && (
          <span className="rounded-md border border-white/10 px-2 py-0.5 text-xs font-medium tracking-widest text-forest-200 uppercase">
            {plan.badge}
          </span>
        )}
      </div>
      <h3
        id={`plano-${plan.code}`}
        className="mb-4 font-display text-3xl tracking-tight text-white"
      >
        {plan.name}
      </h3>
      <p className="mb-8 flex items-baseline gap-1">
        <span
          className={cn(
            'font-display font-light text-white',
            featured ? 'text-5xl tracking-tighter lg:text-6xl' : 'text-4xl lg:text-5xl',
          )}
        >
          {price.value}
        </span>
        {price.period && <span className="text-sm text-forest-300">{price.period}</span>}
      </p>
      <p
        className={cn(
          'mb-8 border-b pb-8 text-sm leading-relaxed text-forest-300',
          featured ? 'border-white/10' : 'border-white/5',
        )}
      >
        {PLAN_TEXT[plan.code]}
      </p>

      <ul className={cn('mb-10 flex-1', featured ? 'space-y-5' : 'space-y-4')}>
        {plan.highlights.map((item) => (
          <li
            key={item}
            className={cn(
              'flex items-center gap-3 text-sm',
              featured ? 'text-white' : 'text-forest-200',
            )}
          >
            {featured ? (
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-forest-950">
                <Icon name="solar:check-read-linear" size={14} />
              </span>
            ) : (
              <Icon
                name="solar:check-circle-linear"
                size={18}
                className="shrink-0 text-emerald-400"
              />
            )}
            {item}
          </li>
        ))}
      </ul>

      {plan.enabled ? (
        <Link
          href="/signup"
          className="relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-linear-to-r from-emerald-500 to-emerald-600 py-4 text-sm font-medium text-white transition-all duration-300 hover:scale-[1.02] hover:shadow-lg hover:shadow-emerald-500/25"
        >
          Criar conta grátis
          <Icon name="solar:arrow-right-linear" size={18} />
        </Link>
      ) : (
        <button
          type="button"
          disabled
          className="w-full cursor-not-allowed rounded-xl border border-white/10 py-4 text-sm font-medium text-forest-300"
        >
          Em breve
        </button>
      )}
    </article>
  );
}

export function LandingPricing({ plans }: { plans: PlanResponse[] }) {
  return (
    <section
      id="planos"
      aria-labelledby="planos-titulo"
      className="relative scroll-mt-18 overflow-hidden border-t border-white/5 bg-forest-950 py-24 md:py-32"
    >
      <GridLines dark />
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 size-200 -translate-1/2 rounded-full bg-emerald-900/20 blur-[120px]"
      />
      <div className="relative z-10 mx-auto max-w-400 px-6 md:px-12">
        <div className="mb-16 flex flex-col items-center text-center md:mb-24">
          <h2
            id="planos-titulo"
            className="mb-6 font-display text-4xl font-light tracking-tighter text-balance text-white md:text-5xl lg:text-6xl"
          >
            Comece grátis, <span className="font-normal text-emerald-400">cresça depois</span>
          </h2>
          <p className="max-w-xl text-lg text-forest-300">
            No MVP só o plano Free está disponível, com todos os módulos. Pro e Enterprise chegam em
            breve.
          </p>
        </div>
        <div className="relative grid grid-cols-1 items-start gap-10 lg:grid-cols-3 lg:gap-8">
          {plans.map((plan) => (
            <PlanCard key={plan.code} plan={plan} />
          ))}
        </div>
        <p className="mt-16 text-center text-sm text-forest-300">
          <span className="mr-2 inline-block size-2 animate-pulse rounded-full bg-emerald-500" />
          Sem cartão de crédito. Você pode convidar a equipe logo depois do cadastro.
        </p>
      </div>
    </section>
  );
}
