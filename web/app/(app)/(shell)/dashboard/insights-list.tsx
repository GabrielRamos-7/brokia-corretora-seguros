// Insights do dashboard (PRD, seção 8.15): frases prontas da API, geradas por regras
// determinísticas (não por IA), os de atenção primeiro, cada um com o link para a lista filtrada.
import Link from 'next/link';
import type { DashboardInsight } from '@brokia/shared';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/icon';

export function InsightsList({ insights }: { insights: DashboardInsight[] }) {
  if (insights.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-tile border border-dashed border-forest-900/10 bg-forest-50/60 px-6 py-10 text-center">
        <span className="flex size-11 items-center justify-center rounded-xl bg-white text-emerald-600 shadow-sm shadow-forest-900/5">
          <Icon name="lucide:circle-check" size={20} />
        </span>
        <p className="max-w-xs text-sm text-forest-700">
          Nada pedindo atenção agora. A carteira está em dia.
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-2.5">
      {insights.map((insight) => {
        const attention = insight.severity === 'attention';
        return (
          <li key={insight.code}>
            <Link
              href={insight.link}
              className={cn(
                'group flex items-start gap-3 rounded-tile border p-4 transition-all duration-300 hover:-translate-y-0.5',
                attention
                  ? 'border-warning-200 bg-warning-50/70 hover:border-warning-600/40'
                  : 'border-forest-900/5 bg-forest-50/70 hover:border-emerald-500/30 hover:bg-emerald-50/60',
              )}
            >
              <span
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-lg',
                  attention ? 'bg-white text-warning-800' : 'bg-white text-emerald-700',
                )}
              >
                <Icon name={attention ? 'lucide:triangle-alert' : 'lucide:lightbulb'} size={16} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-[10px] font-semibold tracking-widest uppercase">
                  <span className={attention ? 'text-warning-800' : 'text-emerald-700'}>
                    {attention ? 'Atenção' : 'Informação'}
                  </span>
                </span>
                <span className="text-sm leading-snug text-forest-900">{insight.message}</span>
              </span>
              <Icon
                name="lucide:arrow-right"
                size={16}
                className="mt-1 shrink-0 text-forest-500 transition-transform duration-300 group-hover:translate-x-1 group-hover:text-forest-950"
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
