// Selos do DS: tag emerald (border-emerald-500/20, bg-emerald-500/5, rounded-md, uppercase,
// tracking-widest) e os tons derivados forest/warning/danger (seção 12.2, "Status → cor").
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type BadgeTone = 'emerald' | 'forest' | 'warning' | 'danger' | 'solid';

const tones: Record<BadgeTone, string> = {
  emerald: 'border-emerald-500/20 bg-emerald-500/5 text-emerald-700',
  forest: 'border-forest-900/5 bg-forest-100 text-forest-800',
  warning: 'border-warning-200 bg-warning-50 text-warning-800',
  danger: 'border-danger-200 bg-danger-50 text-danger-700',
  // "Most Popular": pílula sólida emerald-500 com texto emerald-950.
  solid: 'border-transparent bg-emerald-500 text-emerald-950 shadow-lg shadow-emerald-500/20',
};

const dots: Record<BadgeTone, string> = {
  emerald: 'bg-emerald-500',
  forest: 'bg-forest-500',
  warning: 'bg-warning-600',
  danger: 'bg-danger-600',
  solid: 'bg-emerald-950',
};

export interface BadgeProps {
  tone?: BadgeTone;
  /** Ponto de status à esquerda (pulsa quando `pulse`). */
  dot?: boolean;
  pulse?: boolean;
  className?: string;
  children: ReactNode;
}

export function Badge({ tone = 'emerald', dot, pulse, className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-semibold tracking-widest whitespace-nowrap uppercase',
        tone === 'solid' && 'rounded-full px-3 py-1 font-bold',
        tones[tone],
        className,
      )}
    >
      {dot && (
        <span className={cn('size-1.5 rounded-full', dots[tone], pulse && 'animate-pulse')} />
      )}
      {children}
    </span>
  );
}

/** Sobrelinha de seção do DS: traço + texto uppercase, sem numeração. */
export function Eyebrow({
  children,
  dark,
  className,
}: {
  children: ReactNode;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <span className={cn('h-px w-8', dark ? 'bg-forest-600' : 'bg-forest-900/30')} />
      <span
        className={cn(
          'text-xs font-medium tracking-widest uppercase',
          dark ? 'text-forest-300' : 'text-forest-900',
        )}
      >
        {children}
      </span>
    </div>
  );
}
