import type { CSSProperties } from 'react';
import { cn } from '@/lib/cn';

/** Bloco de carregamento: forest-100 com pulso suave (derivado do DS). */
export function Skeleton({
  className,
  style,
}: {
  className?: string;
  /** Dimensões variáveis (ex.: alturas das barras do skeleton de gráfico). */
  style?: CSSProperties;
}) {
  return (
    <div
      aria-hidden
      style={style}
      className={cn('animate-shimmer rounded-xl bg-forest-100', className)}
    />
  );
}

/** Linhas de texto em carregamento. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2.5', className)} aria-hidden>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cn('h-3.5', i === lines - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  );
}
