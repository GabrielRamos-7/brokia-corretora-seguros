// Estado vazio: ícone em ladrilho forest-50, título e texto de apoio, ação opcional.
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './icon';
import type { IconName } from './icons';

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: IconName;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-16 text-center', className)}>
      <span className="relative flex size-16 items-center justify-center rounded-2xl border border-forest-900/5 bg-forest-50 text-forest-600">
        <span aria-hidden className="absolute inset-0 rounded-2xl bg-emerald-200/30 blur-xl" />
        <Icon name={icon} size={28} className="relative" />
      </span>
      <h3 className="mt-5 font-display text-xl font-light tracking-tight text-forest-950">
        {title}
      </h3>
      {description && (
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-forest-700">{description}</p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
