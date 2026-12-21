'use client';

import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { controlClasses, useFieldControl } from './field';
import { Icon } from './icon';
import type { IconName } from './icons';

export interface InputProps extends ComponentProps<'input'> {
  /** Ícone lucide à esquerda. */
  icon?: IconName;
  /** Elemento à direita (botão de mostrar senha, sufixo...). */
  trailing?: ReactNode;
  invalid?: boolean;
}

export function Input({ icon, trailing, invalid, className, id, ...props }: InputProps) {
  const field = useFieldControl();
  const isInvalid = invalid ?? field?.invalid ?? false;
  return (
    <div className="relative">
      {icon && (
        <Icon
          name={icon}
          size={18}
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-forest-500"
        />
      )}
      <input
        id={id ?? field?.id}
        aria-invalid={isInvalid || undefined}
        aria-describedby={field?.describedBy}
        className={controlClasses(
          isInvalid,
          cn('h-12', icon ? 'pl-11' : 'pl-4', trailing ? 'pr-12' : 'pr-4', className),
        )}
        {...props}
      />
      {trailing && <div className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</div>}
    </div>
  );
}
