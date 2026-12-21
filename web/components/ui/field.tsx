// Campo de formulário derivado do DS (seção "Componentes da aplicação"): rótulo forest-800,
// ajuda forest-600 e erro danger-700 com ícone, ligados ao controle por aria-describedby.
'use client';

import { createContext, useContext, useId, type ReactNode } from 'react';
import { translateKnownMessage } from '@/lib/api-messages';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

interface FieldContextValue {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

/** Ids e estado do campo atual (para Input, Select, Textarea...). */
export function useFieldControl() {
  return useContext(FieldContext);
}

export interface FieldProps {
  label: ReactNode;
  /** Texto de ajuda abaixo do controle. */
  hint?: ReactNode;
  error?: string;
  /** Marcador "opcional" ao lado do rótulo. */
  optional?: boolean;
  /** Conteúdo à direita do rótulo (ex.: link "Esqueci minha senha"). */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Field({ label, hint, error, optional, aside, className, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <FieldContext.Provider value={{ id, describedBy, invalid: !!error }}>
      <div className={cn('flex flex-col gap-2', className)}>
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={id} className="text-sm font-medium text-forest-800">
            {label}
            {optional && (
              <span className="ml-1.5 text-xs font-normal text-forest-600">(opcional)</span>
            )}
          </label>
          {aside}
        </div>
        {children}
        {error ? (
          <p id={errorId} className="flex items-start gap-1.5 text-xs font-medium text-danger-700">
            <Icon name="lucide:circle-alert" size={14} className="mt-px shrink-0" />
            {translateKnownMessage(error)}
          </p>
        ) : (
          hint && (
            <p id={hintId} className="text-xs leading-relaxed text-forest-600">
              {hint}
            </p>
          )
        )}
      </div>
    </FieldContext.Provider>
  );
}

/** Classes da caixa dos controles de texto (input, select, textarea). */
export function controlClasses(invalid: boolean, className?: string) {
  return cn(
    'w-full rounded-xl border bg-white text-base text-forest-950 sm:text-[15px] shadow-sm shadow-forest-900/5 transition-all duration-200 placeholder:text-forest-400',
    'focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-forest-50 disabled:text-forest-500',
    invalid
      ? 'border-danger-600/60 focus:border-danger-600 focus:ring-danger-600/10'
      : 'border-forest-900/10 hover:border-forest-900/20 focus:border-emerald-500/60 focus:ring-emerald-500/10',
    className,
  );
}
