// Superfícies do DS: painel branco elevado (bg-white, borda forest-900/5, sombra forest-900/5).
// `panel` (rounded-panel, 2rem) é o cartão de conteúdo da aplicação; `raised` (rounded-card,
// 2.5rem) é o painel grande das páginas públicas.
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface CardProps extends ComponentProps<'div'> {
  variant?: 'panel' | 'raised' | 'tile';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const variants = {
  panel: 'rounded-panel',
  raised: 'rounded-card',
  tile: 'rounded-tile',
};

const paddings = {
  none: '',
  sm: 'p-5',
  md: 'p-6 md:p-8',
  lg: 'p-8 md:p-12',
};

export function Card({ variant = 'panel', padding = 'md', className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'border border-forest-900/5 bg-white shadow-card',
        variants[variant],
        paddings[padding],
        className,
      )}
      {...props}
    />
  );
}

/** Cabeçalho de cartão: título DM Sans e ações à direita. */
export function CardHeader({
  title,
  description,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-6 flex flex-wrap items-start justify-between gap-4', className)}>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-xl font-normal tracking-tight text-forest-950">
            {title}
          </h2>
        </div>
        {description && <p className="text-sm leading-relaxed text-forest-600">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
