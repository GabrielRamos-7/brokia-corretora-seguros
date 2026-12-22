'use client';

// Rosca com o total no centro e a legenda em lista (nome, participação e valor), cores na ordem
// da série do DS. Participação e total vêm da API.
import { Cell, Pie, PieChart, Tooltip } from 'recharts';
import { cn } from '@/lib/cn';
import {
  ChartContainer,
  ChartTooltipContent,
  formatValue,
  seriesColor,
  useChartAnimation,
  type ValueFormat,
} from './chart';

export interface DonutSlice {
  key: string;
  name: string;
  value: string | number;
  /** Participação já calculada pela API (exibida na legenda). */
  percent?: number;
  /** Cor própria (padrão: série do DS na ordem). */
  color?: string;
}

export interface DonutChartProps {
  data: DonutSlice[];
  valueFormat?: ValueFormat;
  centerLabel?: string;
  centerValue?: string;
  className?: string;
  label: string;
}

export function DonutChart({
  data,
  valueFormat = 'money',
  centerLabel,
  centerValue,
  className,
  label,
}: DonutChartProps) {
  const animation = useChartAnimation();
  const slices = data.map((slice, index) => ({
    ...slice,
    amount: Number(slice.value),
    fill: slice.color ?? seriesColor(index),
  }));
  const config = { amount: { label: 'Valor', format: valueFormat } };

  return (
    <div
      className={cn(
        'grid items-center gap-6 sm:grid-cols-[minmax(0,13rem)_1fr] xl:grid-cols-1 2xl:grid-cols-[minmax(0,13rem)_1fr]',
        className,
      )}
    >
      <div className="relative mx-auto aspect-square w-full max-w-52">
        <ChartContainer config={config} className="size-full" role="img" aria-label={label}>
          <PieChart>
            <Tooltip
              content={({ active, payload }) => (
                <ChartTooltipContent
                  active={active}
                  payload={payload}
                  hideLabel
                  nameKey="name"
                  colorKey="fill"
                />
              )}
            />
            <Pie
              data={slices}
              dataKey="amount"
              nameKey="name"
              innerRadius="64%"
              outerRadius="100%"
              paddingAngle={slices.length > 1 ? 2 : 0}
              cornerRadius={4}
              strokeWidth={0}
              {...animation}
            >
              {slices.map((slice) => (
                <Cell key={slice.key} fill={slice.fill} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>
        {(centerLabel || centerValue) && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            {centerValue && (
              <span className="font-display text-lg font-light tracking-tight text-forest-950">
                {centerValue}
              </span>
            )}
            {centerLabel && (
              <span className="text-[10px] font-semibold tracking-widest text-forest-600 uppercase">
                {centerLabel}
              </span>
            )}
          </div>
        )}
      </div>
      <ul className="flex min-w-0 flex-col divide-y divide-forest-900/5">
        {slices.map((slice) => (
          <li key={slice.key} className="flex items-center justify-between gap-3 py-2">
            <span className="flex min-w-0 items-center gap-2.5 text-sm text-forest-800">
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-[3px]"
                style={{ backgroundColor: slice.fill }}
              />
              <span className="truncate">{slice.name}</span>
            </span>
            <span className="flex shrink-0 items-baseline gap-2">
              {slice.percent !== undefined && (
                <span className="rounded-md bg-emerald-100/50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                  {formatValue(slice.percent, 'percent')}
                </span>
              )}
              <span className="font-mono text-xs text-forest-700">
                {formatValue(slice.value, valueFormat)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
