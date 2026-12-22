// Valores de comissão e repasse (PRD, seção 8.12). Negativos (estornos) usam o estado `danger` e
// sinal explícito "−"; positivos seguem o tom do texto. Sobre forest-950 (`dark`) o negativo usa
// danger-200, que mantém contraste AA. Nenhuma conta: o valor vem da API.
import { cn } from '@/lib/cn';
import { formatMoneyNegative } from '@/lib/format';

export function isNegative(value: string | null | undefined): boolean {
  return !!value && Number(value) < 0;
}

export function Amount({
  value,
  dark,
  strong,
  className,
}: {
  value: string | null | undefined;
  dark?: boolean;
  /** Destaque (valor principal da linha). */
  strong?: boolean;
  className?: string;
}) {
  if (value === null || value === undefined) return <span className="text-forest-500">—</span>;
  const negative = isNegative(value);
  const tone = negative
    ? dark
      ? 'text-danger-200'
      : 'text-danger-700'
    : dark
      ? 'text-white'
      : strong
        ? 'text-forest-950'
        : 'text-forest-700';
  return (
    <span className={cn('font-mono whitespace-nowrap', tone, className)}>
      {formatMoneyNegative(value)}
    </span>
  );
}
