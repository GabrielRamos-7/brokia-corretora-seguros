'use client';

// Área (e linha opcional em eixo próprio) para séries mensais, no estilo do "HUD" do DS
// (Data display): curva suave, traço emerald, preenchimento em degradê que some até a base.
// Os valores chegam prontos da API; aqui só se converte a string decimal em número para plotar.
import { useId } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMonthShort } from '@/lib/format';
import {
  ChartContainer,
  ChartLegend,
  ChartTooltipContent,
  formatAxis,
  seriesVar,
  useChartAnimation,
  type ChartConfig,
  type ValueFormat,
} from './chart';

export interface AreaChartProps<T extends Record<string, unknown>> {
  data: T[];
  /** Campo do eixo X (mês `AAAA-MM` por padrão é formatado como "mar/26"). */
  xKey: keyof T & string;
  /** Séries em área (eixo da esquerda). */
  areas: (keyof T & string)[];
  /** Séries em linha no eixo da direita (ex.: quantidade). */
  lines?: (keyof T & string)[];
  config: ChartConfig;
  leftFormat?: ValueFormat;
  rightFormat?: ValueFormat;
  xFormatter?: (value: string) => string;
  className?: string;
  /** Rótulo acessível (resumo do gráfico). */
  label: string;
}

const toNumber = (value: unknown) => (value === null || value === undefined ? 0 : Number(value));

export function AreaChart<T extends Record<string, unknown>>({
  data,
  xKey,
  areas,
  lines = [],
  config,
  leftFormat = 'int',
  rightFormat = 'int',
  xFormatter = formatMonthShort,
  className = 'h-64 md:h-72',
  label,
}: AreaChartProps<T>) {
  const gradientId = useId().replace(/:/g, '');
  const animation = useChartAnimation();
  const plotted = data.map((row) => {
    const out: Record<string, unknown> = { [xKey]: row[xKey] };
    for (const key of [...areas, ...lines]) out[key] = toNumber(row[key]);
    return out;
  });

  return (
    <div className="flex flex-col gap-4">
      <ChartContainer config={config} className={className} role="img" aria-label={label}>
        <ComposedChart data={plotted} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
          <defs>
            {areas.map((key) => (
              <linearGradient key={key} id={`${gradientId}-${key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={seriesVar(key)} stopOpacity={0.35} />
                <stop offset="95%" stopColor={seriesVar(key)} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey={xKey as string}
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            minTickGap={16}
            tickFormatter={(value: string) => xFormatter(value)}
          />
          <YAxis
            yAxisId="left"
            tickLine={false}
            axisLine={false}
            width={72}
            tickFormatter={(value: number) => formatAxis(value, leftFormat)}
          />
          {lines.length > 0 && (
            <YAxis
              yAxisId="right"
              orientation="right"
              tickLine={false}
              axisLine={false}
              width={36}
              allowDecimals={false}
              tickFormatter={(value: number) => formatAxis(value, rightFormat)}
            />
          )}
          <Tooltip
            cursor
            content={({ active, payload, label }) => (
              <ChartTooltipContent active={active} payload={payload} label={label} />
            )}
          />
          {areas.map((key) => (
            <Area
              key={key}
              yAxisId="left"
              dataKey={key as string}
              type="monotone"
              stroke={seriesVar(key)}
              strokeWidth={2.5}
              fill={`url(#${gradientId}-${key})`}
              activeDot={{ r: 5, strokeWidth: 0 }}
              {...animation}
            />
          ))}
          {lines.map((key) => (
            <Line
              key={key}
              yAxisId="right"
              dataKey={key as string}
              type="monotone"
              stroke={seriesVar(key)}
              strokeWidth={2}
              strokeDasharray="4 4"
              dot={false}
              activeDot={{ r: 4, strokeWidth: 0 }}
              {...animation}
            />
          ))}
        </ComposedChart>
      </ChartContainer>
      <ChartLegend config={config} keys={[...areas, ...lines]} />
    </div>
  );
}
