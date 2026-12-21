'use client';

import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { controlClasses, useFieldControl } from './field';

export interface TextareaProps extends ComponentProps<'textarea'> {
  invalid?: boolean;
}

export function Textarea({ invalid, className, id, rows = 4, ...props }: TextareaProps) {
  const field = useFieldControl();
  const isInvalid = invalid ?? field?.invalid ?? false;
  return (
    <textarea
      id={id ?? field?.id}
      rows={rows}
      aria-invalid={isInvalid || undefined}
      aria-describedby={field?.describedBy}
      className={controlClasses(isInvalid, cn('resize-y px-4 py-3 leading-relaxed', className))}
      {...props}
    />
  );
}
