'use client';

// Toggle segmentado do DS ("Billing toggle"). Em fundo escuro: poço forest-900/50 e selecionado
// forest-800. Em fundo claro (derivado): poço forest-100 e selecionado branco com sombra.
import { cn } from '@/lib/cn';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  /** Contador opcional ao lado do rótulo. */
  count?: number;
}

export interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  label: string;
  dark?: boolean;
  className?: string;
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  dark,
  className,
}: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border p-1',
        dark
          ? 'border-white/10 bg-forest-900/50 backdrop-blur-sm'
          : 'border-forest-900/5 bg-forest-100',
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-medium tracking-wide transition-all duration-300',
              dark
                ? selected
                  ? 'border border-white/5 bg-forest-800 text-white shadow-lg'
                  : 'text-forest-300 hover:text-white'
                : selected
                  ? 'bg-white text-forest-950 shadow-md shadow-forest-900/10'
                  : 'text-forest-600 hover:text-forest-950',
            )}
          >
            {option.label}
            {option.count !== undefined && option.count > 0 && (
              <span
                className={cn(
                  'rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold',
                  selected ? 'bg-emerald-100 text-emerald-800' : 'bg-white/60 text-forest-700',
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
