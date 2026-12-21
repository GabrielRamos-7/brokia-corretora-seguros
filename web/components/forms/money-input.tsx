'use client';

// Valor em reais com máscara pt-BR na digitação (PRD, seção 12.5): os dígitos entram pela direita
// ("123456" → "1.234,56") e o formulário recebe a string decimal com ponto ("1234.56").
import { Input, type InputProps } from '@/components/ui/input';
import { decimalToDisplay, maskDecimal } from '@/lib/masks';

export interface MoneyInputProps extends Omit<InputProps, 'value' | 'onChange' | 'type'> {
  /** String decimal com ponto (`"1234.56"`) ou vazio. */
  value: string | null | undefined;
  onValueChange: (value: string) => void;
}

export function MoneyInput({ value, onValueChange, ...props }: MoneyInputProps) {
  return (
    <Input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      leading="R$"
      placeholder="0,00"
      value={decimalToDisplay(value)}
      onChange={(event) => onValueChange(maskDecimal(event.target.value).value)}
      className="text-right font-mono"
    />
  );
}
