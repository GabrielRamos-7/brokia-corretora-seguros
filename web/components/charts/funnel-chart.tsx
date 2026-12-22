'use client';

// Funil de negociações (PRD, seção 8.15): um nível por etapa, na ordem do pipeline, com a
// quantidade e o prêmio esperado vindos da API. Feito em HTML (e não com o `Funnel` do
// Recharts) para os rótulos ficarem legíveis em qualquer largura: cada nível é uma barra
// centralizada, com largura proporcional à quantidade, na cor da etapa (allowlist do DS).
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { formatValue, seriesColor, type ValueFormat } from './chart';

export interface FunnelLevel {
  key: string;
  name: string;
  count: number;
  /** Valor secundário (ex.: prêmio esperado). */
  amount?: string | number;
  /** Cor (variável CSS do DS). */
  color?: string;
  /** Selo ao lado do nome (ex.: "Ganha"). */
  tag?: ReactNode;
}

export interface FunnelChartProps {
  levels: FunnelLevel[];
  amountFormat?: ValueFormat;
  countLabel?: (count: number) => string;
  className?: string;
  label: string;
}

const MIN_WIDTH = 10;

export function FunnelChart({
  levels,
  amountFormat = 'money',
  countLabel = (count) => (count === 1 ? '1 negociação' : `${formatValue(count)} negociações`),
  className,
  label,
}: FunnelChartProps) {
  const max = Math.max(1, ...levels.map((level) => level.count));

  return (
    <ol aria-label={label} className={cn('flex flex-col gap-2.5', className)}>
      {levels.map((level, index) => {
        // Proporção só visual (largura da barra), nunca exibida como métrica.
        const width = Math.max(MIN_WIDTH, (level.count / max) * 100);
        const color = level.color ?? seriesColor(index);
        return (
          <li key={level.key} className="group flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2 text-forest-800">
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="truncate font-medium text-forest-950">{level.name}</span>
                {level.tag}
              </span>
              <span className="shrink-0 font-mono text-xs text-forest-700">
                {level.amount !== undefined && formatValue(level.amount, amountFormat)}
              </span>
            </div>
            <div className="relative flex h-9 items-center justify-center rounded-xl bg-forest-50">
              <div
                className="absolute inset-y-0 left-1/2 -translate-x-1/2 rounded-xl opacity-90 transition-all duration-700 ease-spectra group-hover:opacity-100"
                style={{ width: `${width}%`, backgroundColor: color }}
              />
              <span className="relative rounded-md bg-white/85 px-2 py-0.5 font-mono text-[11px] font-semibold text-forest-950 shadow-sm shadow-forest-900/10">
                {countLabel(level.count)}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
