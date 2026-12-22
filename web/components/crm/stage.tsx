'use client';

// Etapas do funil (PRD, seção 8.13): a cor vem da allowlist de tokens do DS (`STAGE_COLORS`). As
// classes ficam escritas por extenso aqui para o Tailwind gerá-las (nada de `bg-${cor}`).
import { STAGE_COLORS, type StageColor, type StageKind } from '@brokia/shared';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/icon';

const DOT: Record<StageColor, string> = {
  'forest-300': 'bg-forest-300',
  'forest-400': 'bg-forest-400',
  'forest-500': 'bg-forest-500',
  'forest-600': 'bg-forest-600',
  'forest-700': 'bg-forest-700',
  'forest-900': 'bg-forest-900',
  'emerald-400': 'bg-emerald-400',
  'emerald-500': 'bg-emerald-500',
  'emerald-600': 'bg-emerald-600',
  'emerald-700': 'bg-emerald-700',
};

/** Faixa superior da coluna do quadro. */
const BAR: Record<StageColor, string> = {
  'forest-300': 'before:bg-forest-300',
  'forest-400': 'before:bg-forest-400',
  'forest-500': 'before:bg-forest-500',
  'forest-600': 'before:bg-forest-600',
  'forest-700': 'before:bg-forest-700',
  'forest-900': 'before:bg-forest-900',
  'emerald-400': 'before:bg-emerald-400',
  'emerald-500': 'before:bg-emerald-500',
  'emerald-600': 'before:bg-emerald-600',
  'emerald-700': 'before:bg-emerald-700',
};

export const STAGE_COLOR_LABELS: Record<StageColor, string> = {
  'forest-300': 'Floresta 300',
  'forest-400': 'Floresta 400',
  'forest-500': 'Floresta 500',
  'forest-600': 'Floresta 600',
  'forest-700': 'Floresta 700',
  'forest-900': 'Floresta 900',
  'emerald-400': 'Esmeralda 400',
  'emerald-500': 'Esmeralda 500',
  'emerald-600': 'Esmeralda 600',
  'emerald-700': 'Esmeralda 700',
};

export function stageBarClass(color: StageColor): string {
  return BAR[color];
}

export function StageDot({ color, className }: { color: StageColor; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('inline-block size-2.5 shrink-0 rounded-full', DOT[color], className)}
    />
  );
}

/** Nome da etapa com a cor; ganho e perda ganham o ícone do desfecho. */
export function StagePill({
  stage,
  className,
}: {
  stage: { name: string; color: StageColor; kind: StageKind };
  className?: string;
}) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2 text-forest-800', className)}>
      <StageDot color={stage.color} />
      <span className="truncate">{stage.name}</span>
      {stage.kind === 'WON' && (
        <Icon name="lucide:thumbs-up" size={13} className="shrink-0 text-emerald-600" />
      )}
      {stage.kind === 'LOST' && (
        <Icon name="lucide:thumbs-down" size={13} className="shrink-0 text-danger-600" />
      )}
    </span>
  );
}

/** Escolha de cor da etapa: grupo de rádios com as amostras da paleta. */
export function StageColorPicker({
  value,
  onChange,
  label = 'Cor da etapa',
  invalid,
}: {
  value: StageColor | null;
  onChange: (color: StageColor) => void;
  label?: string;
  invalid?: boolean;
}) {
  const move = (from: StageColor, step: number) => {
    const index = STAGE_COLORS.indexOf(from);
    const next = STAGE_COLORS[(index + step + STAGE_COLORS.length) % STAGE_COLORS.length]!;
    onChange(next);
    return next;
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-invalid={invalid || undefined}
      className="flex flex-wrap gap-2"
    >
      {STAGE_COLORS.map((color, index) => {
        const selected = color === value;
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={STAGE_COLOR_LABELS[color]}
            title={STAGE_COLOR_LABELS[color]}
            tabIndex={selected || (!value && index === 0) ? 0 : -1}
            onClick={() => onChange(color)}
            onKeyDown={(event) => {
              const step =
                event.key === 'ArrowRight' || event.key === 'ArrowDown'
                  ? 1
                  : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
                    ? -1
                    : 0;
              if (!step) return;
              event.preventDefault();
              const next = move(color, step);
              const group = event.currentTarget.parentElement;
              group
                ?.querySelector<HTMLButtonElement>(`[aria-label="${STAGE_COLOR_LABELS[next]}"]`)
                ?.focus();
            }}
            className={cn(
              'flex size-10 items-center justify-center rounded-full border-2 transition-all duration-200 focus-visible:ring-4 focus-visible:ring-emerald-500/20 focus-visible:outline-none',
              selected ? 'border-forest-950' : 'border-transparent hover:border-forest-900/20',
            )}
          >
            <span
              className={cn('flex size-7 items-center justify-center rounded-full', DOT[color])}
            >
              {selected && (
                <Icon
                  name="lucide:check"
                  size={14}
                  className={
                    color === 'forest-300' || color === 'emerald-400'
                      ? 'text-forest-950'
                      : 'text-white'
                  }
                />
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
