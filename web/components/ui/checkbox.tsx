'use client';

import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

export interface CheckboxProps extends Omit<ComponentProps<'input'>, 'type'> {
  label: ReactNode;
  description?: ReactNode;
  error?: string;
}

/** Caixa de seleção derivada do DS: marcada em emerald-500 com o check do disco dos planos. */
export function Checkbox({ label, description, error, className, id, ...props }: CheckboxProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = error ? `${inputId}-error` : undefined;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className="group flex cursor-pointer items-start gap-3">
        <span className="relative mt-0.5 flex size-5 shrink-0 items-center justify-center">
          <input
            id={inputId}
            type="checkbox"
            aria-invalid={!!error || undefined}
            aria-describedby={errorId}
            className={cn(
              'peer size-5 cursor-pointer appearance-none rounded-md border bg-white transition-all duration-200',
              'checked:border-emerald-500 checked:bg-emerald-500 focus-visible:ring-4 focus-visible:ring-emerald-500/15 focus-visible:outline-none',
              error
                ? 'border-danger-600/60'
                : 'border-forest-900/20 group-hover:border-emerald-500/50',
            )}
            {...props}
          />
          <Icon
            name="lucide:check"
            size={14}
            className="pointer-events-none absolute text-forest-950 opacity-0 transition-opacity peer-checked:opacity-100"
          />
        </span>
        <span className="flex flex-col gap-0.5">
          <span className="text-sm leading-snug text-forest-800">{label}</span>
          {description && <span className="text-xs text-forest-600">{description}</span>}
        </span>
      </label>
      {error && (
        <p
          id={errorId}
          className="flex items-center gap-1.5 pl-8 text-xs font-medium text-danger-700"
        >
          <Icon name="lucide:circle-alert" size={14} />
          {error}
        </p>
      )}
    </div>
  );
}
