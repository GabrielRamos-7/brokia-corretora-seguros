'use client';

// Percentual com vírgula pt-BR (PRD, seção 12.5): até 3 dígitos inteiros e 2 casas; o formulário
// recebe a string com ponto ("15.5"), como os contratos esperam. A faixa válida é da API/Zod.
import { Input, InputSuffix, type InputProps } from '@/components/ui/input';

export interface PercentInputProps extends Omit<InputProps, 'value' | 'onChange' | 'type'> {
  /** String decimal com ponto (`"15.50"`) ou vazio. */
  value: string | null | undefined;
  onValueChange: (value: string) => void;
}

/** Limpa o texto digitado: dígitos e uma vírgula, no máximo 3 inteiros e 2 decimais. */
function sanitize(raw: string): string {
  const cleaned = raw.replace(/\./g, ',').replace(/[^\d,]/g, '');
  const [integer = '', ...rest] = cleaned.split(',');
  const int = integer.slice(0, 3);
  if (rest.length === 0) return int;
  return `${int || '0'},${rest.join('').slice(0, 2)}`;
}

export function PercentInput({ value, onValueChange, ...props }: PercentInputProps) {
  const display = value ? value.replace('.', ',') : '';
  return (
    <Input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      placeholder="0,00"
      value={display}
      onChange={(event) => onValueChange(sanitize(event.target.value).replace(',', '.'))}
      onBlur={(event) => {
        // "15," vira "15" ao sair do campo.
        if (value?.endsWith('.')) onValueChange(value.slice(0, -1));
        props.onBlur?.(event);
      }}
      trailing={<InputSuffix>%</InputSuffix>}
      className="text-right font-mono"
    />
  );
}
