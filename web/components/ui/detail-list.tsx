// Lista de dados de um registro (rótulo uppercase tracking-widest forest-600 sobre o valor
// forest-950, como os rótulos da tabela do DS). Valores vazios aparecem como "—".
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface DetailItem {
  label: string;
  value: ReactNode;
  /** Valor em fonte mono (documentos, códigos, números). */
  mono?: boolean;
  /** Ocupa a linha inteira. */
  wide?: boolean;
}

export function DetailList({
  items,
  columns = 2,
  className,
}: {
  items: DetailItem[];
  columns?: 2 | 3;
  className?: string;
}) {
  return (
    <dl
      className={cn(
        'grid gap-x-8 gap-y-6 sm:grid-cols-2',
        columns === 3 && 'xl:grid-cols-3',
        className,
      )}
    >
      {items.map((item) => {
        const empty = item.value === null || item.value === undefined || item.value === '';
        return (
          <div key={item.label} className={cn('min-w-0', item.wide && 'sm:col-span-full')}>
            <dt className="text-[10px] font-semibold tracking-widest text-forest-600 uppercase">
              {item.label}
            </dt>
            <dd
              className={cn(
                'mt-1.5 text-sm leading-relaxed wrap-break-word',
                empty ? 'text-forest-500' : 'text-forest-950',
                item.mono && !empty && 'font-mono',
                item.wide && 'whitespace-pre-line',
              )}
            >
              {empty ? '—' : item.value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
