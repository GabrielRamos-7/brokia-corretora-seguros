'use client';

import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { controlClasses, useFieldControl } from './field';
import { Icon } from './icon';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<ComponentProps<'select'>, 'children'> {
  options: SelectOption[];
  placeholder?: string;
  invalid?: boolean;
}

/** `<select>` nativo (acessível e com teclado do sistema) com a caixa dos controles do DS. */
export function Select({ options, placeholder, invalid, className, id, ...props }: SelectProps) {
  const field = useFieldControl();
  const isInvalid = invalid ?? field?.invalid ?? false;
  return (
    <div className="relative">
      <select
        id={id ?? field?.id}
        aria-invalid={isInvalid || undefined}
        aria-describedby={field?.describedBy}
        className={controlClasses(isInvalid, cn('h-12 appearance-none pr-11 pl-4', className))}
        {...props}
      >
        {placeholder !== undefined && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      <Icon
        name="lucide:chevron-down"
        size={18}
        className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-forest-500"
      />
    </div>
  );
}
