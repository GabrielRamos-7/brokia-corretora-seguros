// Moldura dos gráficos (PRD, seção 12.5): painel branco rounded-panel com sombra do DS, título
// DM Sans, descrição, ações à direita e os estados de carregamento e vazio embutidos.
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { Skeleton } from '@/components/ui/skeleton';

export interface ChartCardProps {
  title: ReactNode;
  description?: ReactNode;
  /** Ações ou resumo à direita do título (ex.: total). */
  actions?: ReactNode;
  loading?: boolean;
  /** Sem dados: mostra o estado vazio no lugar do gráfico. */
  empty?: boolean;
  emptyIcon?: IconName;
  emptyText?: ReactNode;
  footer?: ReactNode;
  /** Altura reservada para o skeleton e o vazio (classes Tailwind). */
  bodyClassName?: string;
  className?: string;
  children?: ReactNode;
}

export function ChartCard({
  title,
  description,
  actions,
  loading,
  empty,
  emptyIcon = 'lucide:chart-bar',
  emptyText = 'Sem dados para o período.',
  footer,
  bodyClassName = 'min-h-64',
  className,
  children,
}: ChartCardProps) {
  return (
    <section
      aria-busy={loading || undefined}
      className={cn(
        'flex min-w-0 flex-col rounded-panel border border-forest-900/5 bg-white p-5 shadow-card md:p-6',
        className,
      )}
    >
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-display text-lg font-normal tracking-tight text-forest-950 md:text-xl">
            {title}
          </h2>
          {description && <p className="text-sm leading-relaxed text-forest-600">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </header>
      <div className={cn('flex min-w-0 flex-1 flex-col', bodyClassName)}>
        {loading ? (
          <div className="flex flex-1 flex-col justify-end gap-3" aria-label="Carregando">
            <div className="flex flex-1 items-end gap-2">
              {[40, 65, 50, 80, 60, 90, 70].map((h, i) => (
                <Skeleton key={i} className="flex-1 rounded-lg" style={{ height: `${h}%` }} />
              ))}
            </div>
            <Skeleton className="h-3 w-full" />
          </div>
        ) : empty ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-tile border border-dashed border-forest-900/10 bg-forest-50/60 px-6 py-10 text-center">
            <span className="flex size-11 items-center justify-center rounded-xl bg-white text-forest-500 shadow-sm shadow-forest-900/5">
              <Icon name={emptyIcon} size={20} />
            </span>
            <p className="max-w-xs text-sm text-forest-700">{emptyText}</p>
          </div>
        ) : (
          children
        )}
      </div>
      {footer && !loading && !empty && (
        <footer className="mt-5 border-t border-forest-900/5 pt-4">{footer}</footer>
      )}
    </section>
  );
}
