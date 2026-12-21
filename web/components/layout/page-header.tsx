// Cabeçalho das telas internas: sobrelinha (Eyebrow do DS), título DM Sans light com a segunda
// parte em forest-800, descrição e ações à direita.
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Eyebrow } from '@/components/ui/badge';

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn('mb-8 flex flex-wrap items-end justify-between gap-6 md:mb-10', className)}
    >
      <div className="flex max-w-3xl min-w-0 flex-col gap-4">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="font-display text-3xl leading-[1.05] font-light tracking-tight text-forest-950 md:text-5xl">
          {title}
        </h1>
        {description && (
          <p className="text-base leading-relaxed text-forest-700 md:text-lg">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}
