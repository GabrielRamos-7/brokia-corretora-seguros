'use client';

// Primitivos dos gráficos (PRD, seções 12.2 e 12.5), no padrão do `chart` do shadcn/ui
// (ChartContainer + config por série + conteúdo próprio de tooltip e legenda) adaptado ao DS
// Spectra: Recharts, série categórica na ordem do DS, eixos e grade forest-200, rótulos
// forest-600, tooltip em cartão branco rounded-tile. As cores vêm das variáveis CSS de
// `app/globals.css` (`--chart-*`), nunca de hex no componente.
import {
  createContext,
  useContext,
  useId,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { ResponsiveContainer } from 'recharts';
import { cn } from '@/lib/cn';
import {
  formatCompactMoney,
  formatInt,
  formatMoneyNegative,
  formatMonthLong,
  formatPercent,
} from '@/lib/format';

/** Série categórica do DS, na ordem (seção 12.2). */
export const CHART_SERIES = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--chart-6)',
  'var(--chart-7)',
  'var(--chart-8)',
] as const;

/** Cor da série `index` (repete a paleta depois da 8ª). */
export function seriesColor(index: number): string {
  return CHART_SERIES[index % CHART_SERIES.length]!;
}

export const CHART_TOKENS = {
  grid: 'var(--chart-grid)',
  axis: 'var(--chart-axis)',
  label: 'var(--chart-label)',
  cursor: 'var(--chart-cursor)',
  positive: 'var(--chart-positive)',
  negative: 'var(--chart-negative)',
  surface: 'var(--chart-surface)',
} as const;

export type ValueFormat = 'money' | 'int' | 'percent';

/** Valor exibido no tooltip, na legenda e nos rótulos (só formatação). */
export function formatValue(value: unknown, format: ValueFormat = 'int'): string {
  if (value === null || value === undefined || value === '') return '—';
  if (format === 'money') return formatMoneyNegative(value as string | number);
  if (format === 'percent') return formatPercent(value as string | number);
  return formatInt(value as string | number);
}

/** Rótulo curto dos eixos. */
export function formatAxis(value: unknown, format: ValueFormat = 'int'): string {
  if (format === 'money') return formatCompactMoney(value as number);
  if (format === 'percent') return `${formatInt(value as number)}%`;
  return formatInt(value as number);
}

export interface ChartSeriesConfig {
  label: string;
  /** Cor (variável CSS do DS, ex.: `var(--chart-1)`). */
  color?: string;
  format?: ValueFormat;
}

export type ChartConfig = Record<string, ChartSeriesConfig>;

const ChartContext = createContext<{ config: ChartConfig } | null>(null);

export function useChartConfig(): ChartConfig {
  const context = useContext(ChartContext);
  if (!context) throw new Error('useChartConfig precisa estar dentro de <ChartContainer>.');
  return context.config;
}

/** Variável CSS da cor de uma série do `config` (`--series-<chave>`). */
export function seriesVar(key: string): string {
  return `var(--series-${key})`;
}

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

/** Animação dos gráficos (DS: 200–700 ms); desligada com "reduzir movimento". */
export function useChartAnimation(): { isAnimationActive: boolean; animationDuration: number } {
  const reduced = useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia(reducedMotionQuery);
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    },
    () => window.matchMedia(reducedMotionQuery).matches,
    () => true,
  );
  return { isAnimationActive: !reduced, animationDuration: 700 };
}

/**
 * Contêiner responsivo: expõe as cores do `config` como `--series-<chave>` e aplica o tema do
 * DS às classes do Recharts (eixos, grade, cursor, legenda).
 */
export function ChartContainer({
  config,
  className,
  children,
  style,
  ...props
}: Omit<ComponentProps<'div'>, 'children'> & {
  config: ChartConfig;
  children: ComponentProps<typeof ResponsiveContainer>['children'];
}) {
  const id = useId();
  const vars = Object.fromEntries(
    Object.entries(config)
      .filter(([, item]) => item.color)
      .map(([key, item]) => [`--series-${key}`, item.color]),
  ) as CSSProperties;

  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-chart={id}
        style={{ ...vars, ...style }}
        className={cn(
          'relative w-full text-xs',
          '[&_.recharts-cartesian-axis-tick_text]:fill-forest-600',
          '[&_.recharts-cartesian-grid_line]:stroke-forest-200 [&_.recharts-cartesian-grid_line]:[stroke-dasharray:3_3]',
          '[&_.recharts-curve.recharts-tooltip-cursor]:stroke-forest-300',
          '[&_.recharts-rectangle.recharts-tooltip-cursor]:fill-forest-100/60',
          '[&_.recharts-sector]:outline-hidden [&_.recharts-surface]:outline-hidden [&_.recharts-layer]:outline-hidden',
          className,
        )}
        {...props}
      >
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  );
}

interface TooltipItem {
  dataKey?: unknown;
  name?: unknown;
  value?: unknown;
  color?: string;
  fill?: string;
  payload?: Record<string, unknown>;
}

/**
 * Conteúdo do tooltip (`<Tooltip content={...} />`): cartão branco rounded-tile, rótulo e uma
 * linha por série com o indicador de cor e o valor em mono.
 */
export function ChartTooltipContent({
  active,
  payload,
  label,
  formatLabel,
  hideLabel,
  nameKey,
  colorKey,
}: {
  active?: boolean;
  payload?: readonly TooltipItem[];
  label?: unknown;
  /** Formata o rótulo (padrão: mês `AAAA-MM` por extenso). */
  formatLabel?: (label: unknown, items: readonly TooltipItem[]) => ReactNode;
  hideLabel?: boolean;
  /** Campo do item com o nome da linha (gráficos de rosca). */
  nameKey?: string;
  /** Campo do item com a cor (gráficos com cor por item). */
  colorKey?: string;
}) {
  const config = useChartConfig();
  if (!active || !payload?.length) return null;

  const heading = hideLabel
    ? null
    : formatLabel
      ? formatLabel(label, payload)
      : typeof label === 'string' && /^\d{4}-\d{2}$/.test(label)
        ? formatMonthLong(label)
        : (label as ReactNode);

  return (
    <div className="grid min-w-44 gap-2 rounded-tile border border-forest-900/5 bg-white px-4 py-3 text-xs shadow-xl shadow-forest-900/10">
      {heading !== null && heading !== undefined && heading !== '' && (
        <p className="font-medium text-forest-950 first-letter:uppercase">{heading}</p>
      )}
      <ul className="grid gap-1.5">
        {payload.map((item, index) => {
          const key = String(item.dataKey ?? item.name ?? index);
          const entry = config[key];
          const name =
            nameKey && item.payload ? String(item.payload[nameKey] ?? '') : (entry?.label ?? key);
          const color =
            (colorKey && item.payload ? String(item.payload[colorKey] ?? '') : '') ||
            item.color ||
            item.fill ||
            seriesVar(key);
          return (
            <li key={`${key}-${index}`} className="flex items-center justify-between gap-6">
              <span className="flex min-w-0 items-center gap-2 text-forest-700">
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-[3px]"
                  style={{ backgroundColor: color }}
                />
                <span className="truncate">{name}</span>
              </span>
              <span className="font-mono font-medium whitespace-nowrap text-forest-950 tabular-nums">
                {formatValue(item.value, entry?.format)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Legenda em HTML (legível no celular e sem medir texto no SVG). */
export function ChartLegend({
  config,
  keys,
  className,
}: {
  config: ChartConfig;
  keys?: string[];
  className?: string;
}) {
  const items = (keys ?? Object.keys(config)).filter((key) => config[key]);
  return (
    <ul className={cn('flex flex-wrap items-center gap-x-4 gap-y-2', className)}>
      {items.map((key) => (
        <li key={key} className="flex items-center gap-2 text-xs text-forest-700">
          <span
            aria-hidden
            className="size-2.5 rounded-[3px]"
            style={{ backgroundColor: config[key]!.color ?? seriesVar(key) }}
          />
          {config[key]!.label}
        </li>
      ))}
    </ul>
  );
}
