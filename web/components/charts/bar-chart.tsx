'use client';

// Barras verticais (meses), horizontais (ranking por seguradora) ou empilhadas (status por mês),
// com as cores da série do DS. Só plota: os valores vêm prontos da API.
import {
  Bar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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

export interface BarChartProps<T extends Record<string, unknown>> {
  data: T[];
  /** Campo da categoria (mês, nome da seguradora...). */
  categoryKey: keyof T & string;
  series: string[];
  config: ChartConfig;
  /** `horizontal`: barras deitadas, categorias no eixo Y (rankings). */
  orientation?: 'vertical' | 'horizontal';
  stacked?: boolean;
  valueFormat?: ValueFormat;
  /** Formata a categoria no eixo (padrão: mês curto quando `AAAA-MM`). */
  categoryFormatter?: (value: string) => string;
  /** Cor por barra (série única), ex.: "Outras" em tom neutro. */
  cellColor?: (row: T, index: number) => string | undefined;
  legend?: boolean;
  className?: string;
  label: string;
}

const MONTH = /^\d{4}-\d{2}$/;

function defaultCategory(value: string): string {
  return MONTH.test(value) ? formatMonthShort(value) : value;
}

/** Corta nomes longos no eixo (o nome inteiro aparece no tooltip). */
function truncate(value: string, max = 18): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function BarChart<T extends Record<string, unknown>>({
  data,
  categoryKey,
  series,
  config,
  orientation = 'vertical',
  stacked,
  valueFormat = 'int',
  categoryFormatter = defaultCategory,
  cellColor,
  legend = series.length > 1,
  className,
  label,
}: BarChartProps<T>) {
  const animation = useChartAnimation();
  const horizontal = orientation === 'horizontal';
  const plotted = data.map((row) => {
    const out: Record<string, unknown> = { [categoryKey]: row[categoryKey] };
    for (const key of series) out[key] = row[key] === null ? 0 : Number(row[key] ?? 0);
    return out;
  });
  const height = className ?? (horizontal ? undefined : 'h-64 md:h-72');
  // Barras deitadas: altura pela quantidade de categorias, para os nomes não se sobreporem.
  const style =
    horizontal && !className ? { height: Math.max(160, data.length * 40 + 24) } : undefined;
  const radius = (index: number): [number, number, number, number] => {
    if (stacked && index < series.length - 1) return [0, 0, 0, 0];
    return horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0];
  };

  return (
    <div className="flex flex-col gap-4">
      <ChartContainer
        config={config}
        className={height}
        style={style}
        role="img"
        aria-label={label}
      >
        <RechartsBarChart
          data={plotted}
          layout={horizontal ? 'vertical' : 'horizontal'}
          margin={{ top: 4, right: 8, bottom: 0, left: 4 }}
          barCategoryGap={horizontal ? 10 : '24%'}
        >
          <CartesianGrid vertical={horizontal} horizontal={!horizontal} />
          {horizontal ? (
            <>
              <XAxis
                type="number"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                tickFormatter={(value: number) => formatAxis(value, valueFormat)}
              />
              <YAxis
                type="category"
                dataKey={categoryKey as string}
                tickLine={false}
                axisLine={false}
                width={128}
                tickFormatter={(value: string) => truncate(categoryFormatter(String(value)))}
              />
            </>
          ) : (
            <>
              <XAxis
                dataKey={categoryKey as string}
                tickLine={false}
                axisLine={false}
                tickMargin={10}
                minTickGap={8}
                tickFormatter={(value: string) => categoryFormatter(String(value))}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={valueFormat === 'money' ? 72 : 36}
                allowDecimals={false}
                tickFormatter={(value: number) => formatAxis(value, valueFormat)}
              />
            </>
          )}
          <Tooltip
            cursor
            content={({ active, payload, label }) => (
              <ChartTooltipContent active={active} payload={payload} label={label} />
            )}
          />
          {series.map((key, index) => (
            <Bar
              key={key}
              dataKey={key}
              stackId={stacked ? 'stack' : undefined}
              fill={seriesVar(key)}
              radius={radius(index)}
              maxBarSize={horizontal ? 22 : 36}
              {...animation}
            >
              {cellColor &&
                data.map((row, i) => <Cell key={i} fill={cellColor(row, i) ?? seriesVar(key)} />)}
            </Bar>
          ))}
        </RechartsBarChart>
      </ChartContainer>
      {legend && <ChartLegend config={config} keys={series} />}
    </div>
  );
}
