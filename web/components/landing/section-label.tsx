// Sobrelinha das seções da visão "Overview" do DS: ponto emerald, traço e rótulo uppercase.
// Sem o número da pílula do DS: a interface não numera seções (docs/frontend/design-system.md).
// `dark` = sobre forest-950.
import { cn } from '@/lib/cn';

export function SectionLabel({
  children,
  dark,
  className,
}: {
  children: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <span
        aria-hidden
        className={cn('size-1.5 rounded-full', dark ? 'bg-emerald-400' : 'bg-emerald-500')}
      />
      <span className={cn('h-px w-8', dark ? 'bg-forest-600' : 'bg-forest-900/30')} />
      <span
        className={cn(
          'text-xs font-medium tracking-widest uppercase',
          dark ? 'text-forest-300' : 'text-forest-900',
        )}
      >
        {children}
      </span>
    </div>
  );
}

/** Linhas verticais de grade do DS (12 colunas, uma linha a cada duas). */
export function GridLines({ dark, className }: { dark?: boolean; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-0 mx-auto grid h-full w-full max-w-400 grid-cols-12 gap-4 px-6 md:px-12',
        dark ? 'opacity-[0.05]' : 'opacity-[0.08]',
        className,
      )}
    >
      {[1, 3, 5, 7, 9, 11].map((col) => (
        <div
          key={col}
          className={cn(
            'h-full border-l',
            dark ? 'border-white' : 'border-forest-950',
            col !== 1 && 'hidden md:block',
          )}
          style={{ gridColumnStart: col }}
        />
      ))}
      <div
        className={cn('col-end-13 h-full border-r', dark ? 'border-white' : 'border-forest-950')}
      />
    </div>
  );
}
