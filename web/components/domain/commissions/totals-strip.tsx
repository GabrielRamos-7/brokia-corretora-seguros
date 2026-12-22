// Faixa de totais calculados pela API ("Stat pills" do DS sobre forest-950, como a fila de
// renovações): rótulo emerald-200/80, valor em mono. Estornos negativos em danger-200.
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Amount } from './amount';

export interface TotalItem {
  label: string;
  value: string | undefined;
  hint?: ReactNode;
  /** Valor em destaque (saldo, líquido). */
  highlight?: boolean;
}

export function TotalsStrip({
  items,
  title,
  flush,
  className,
}: {
  items: TotalItem[];
  title?: ReactNode;
  /** Sem a margem inferior (dentro de um contêiner com `gap`). */
  flush?: boolean;
  className?: string;
}) {
  return (
    <section
      aria-label="Totais"
      className={cn(
        'relative overflow-hidden rounded-panel bg-forest-950 p-5 md:p-6',
        !flush && 'mb-6',
        className,
      )}
    >
      <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 right-10 size-64 rounded-full bg-emerald-500/15 blur-[90px]"
      />
      {title && (
        <p className="relative mb-4 text-[10px] font-semibold tracking-widest text-emerald-400 uppercase">
          {title}
        </p>
      )}
      <dl
        className={cn(
          'relative grid grid-cols-2 gap-3',
          items.length >= 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4',
        )}
      >
        {items.map((item) => (
          <div
            key={item.label}
            className={cn(
              'group/pill flex flex-col gap-1 rounded-lg border px-4 py-3 shadow-lg backdrop-blur-md transition-all duration-500 hover:scale-[1.02]',
              item.highlight
                ? 'border-emerald-400/40 bg-forest-900/90'
                : 'border-white/10 bg-forest-950/90',
              items.length % 2 === 1 &&
                item === items[items.length - 1] &&
                'col-span-2 lg:col-span-1',
            )}
          >
            <dt className="text-xs font-medium text-emerald-200/80">{item.label}</dt>
            <dd className="text-lg tracking-wider">
              {item.value === undefined ? (
                <span className="font-mono text-white/70">—</span>
              ) : (
                <Amount value={item.value} dark />
              )}
            </dd>
            {item.hint && <p className="text-[11px] leading-snug text-forest-300">{item.hint}</p>}
          </div>
        ))}
      </dl>
    </section>
  );
}
