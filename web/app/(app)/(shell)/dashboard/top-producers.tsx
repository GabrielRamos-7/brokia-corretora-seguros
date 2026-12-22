// Top produtores (PRD, seção 8.15): prêmio emitido no período por produtor, na ordem da API.
// A barra atrás do valor é só visual (proporção ao primeiro colocado).
import Link from 'next/link';
import type { DashboardTopProducer } from '@brokia/shared';
import { formatInt, formatMoney } from '@/lib/format';

export function TopProducers({ producers }: { producers: DashboardTopProducer[] }) {
  const max = Math.max(1, ...producers.map((p) => Number(p.premium)));
  return (
    <ol className="flex flex-col divide-y divide-forest-900/5">
      {producers.map((producer, index) => (
        <li key={producer.producerId}>
          <Link
            href={`/producers/${producer.producerId}`}
            className="group flex items-center gap-4 py-3 transition-colors hover:bg-forest-50/60"
          >
            <span className="w-7 shrink-0 rounded bg-emerald-100/50 px-1.5 py-0.5 text-center font-mono text-xs font-bold tracking-widest text-emerald-700">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate text-sm font-medium text-forest-950 group-hover:text-emerald-700">
                  {producer.name}
                </span>
                <span className="shrink-0 font-mono text-sm text-forest-950">
                  {formatMoney(producer.premium)}
                </span>
              </span>
              <span className="flex items-center gap-3">
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-forest-100">
                  <span
                    className="block h-full rounded-full bg-emerald-500 transition-all duration-700 ease-spectra"
                    style={{ width: `${(Number(producer.premium) / max) * 100}%` }}
                  />
                </span>
                <span className="shrink-0 text-xs text-forest-600">
                  {producer.policies === 1
                    ? '1 apólice'
                    : `${formatInt(producer.policies)} apólices`}
                </span>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
