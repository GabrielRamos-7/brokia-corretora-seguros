// Linha do tempo de status (PRD, seção 12.5): proposta, endosso e histórico do sinistro. Derivada
// do DS (documentada em "Componentes da aplicação"): discos de 32 px ligados por um traço vertical;
// etapa feita em emerald-500 com check, atual com anel emerald pulsante, futura em contorno
// forest, desfecho negativo em danger e nota (registro sem mudança de status) em forest-50 com
// balão. Datas em mono. Quem chama monta as etapas a partir dos dados da API; o componente só
// desenha.
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';

export type TimelineState = 'done' | 'current' | 'upcoming' | 'failed' | 'note';

export interface TimelineStep {
  key: string;
  label: string;
  state: TimelineState;
  /** Data já formatada (dd/mm/aaaa ou dd/mm/aaaa hh:mm). */
  date?: string | null;
  description?: ReactNode;
}

const discs: Record<TimelineState, string> = {
  done: 'border-emerald-500 bg-emerald-500 text-emerald-950',
  current: 'border-emerald-500 bg-white text-emerald-700 ring-4 ring-emerald-500/15',
  upcoming: 'border-forest-200 bg-white text-forest-400',
  failed: 'border-danger-600 bg-danger-600 text-white',
  note: 'border-forest-900/10 bg-forest-50 text-forest-600',
};

const icons: Record<TimelineState, IconName> = {
  done: 'lucide:check',
  current: 'lucide:circle',
  upcoming: 'lucide:circle',
  failed: 'lucide:x',
  note: 'lucide:message-square',
};

export function StatusTimeline({
  steps,
  label,
  className,
}: {
  steps: TimelineStep[];
  /** Rótulo acessível da lista. */
  label: string;
  className?: string;
}) {
  return (
    <ol aria-label={label} className={cn('flex flex-col', className)}>
      {steps.map((step, index) => {
        const last = index === steps.length - 1;
        const next = steps[index + 1];
        return (
          <li
            key={step.key}
            aria-current={step.state === 'current' ? 'step' : undefined}
            className="relative flex gap-4 pb-6 last:pb-0"
          >
            {!last && (
              <span
                aria-hidden
                className={cn(
                  'absolute top-9 bottom-1 left-4 w-px -translate-x-1/2',
                  (step.state === 'done' || step.state === 'note') && next?.state !== 'upcoming'
                    ? 'bg-emerald-500/50'
                    : 'bg-forest-900/10',
                )}
              />
            )}
            <span
              className={cn(
                'relative flex size-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-300',
                discs[step.state],
              )}
            >
              {step.state === 'current' ? (
                <span className="size-2.5 animate-pulse rounded-full bg-emerald-500" />
              ) : (
                <Icon
                  name={icons[step.state]}
                  size={step.state === 'upcoming' ? 10 : step.state === 'note' ? 14 : 16}
                  className={cn(step.state === 'upcoming' && 'fill-current opacity-40')}
                />
              )}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5 pt-1">
              <span
                className={cn(
                  'text-sm font-medium',
                  step.state === 'upcoming' ? 'text-forest-600' : 'text-forest-950',
                  step.state === 'failed' && 'text-danger-700',
                )}
              >
                {step.label}
              </span>
              {step.date && <span className="font-mono text-xs text-forest-600">{step.date}</span>}
              {step.description && (
                <div className="mt-1 text-xs leading-relaxed text-forest-700">
                  {step.description}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
