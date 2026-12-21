'use client';

// Campos com máscara simples (telefone, CEP, placa): mostram o valor formatado e entregam o valor
// cru ao formulário. Formato e faixa válida continuam sendo checados pelos schemas.
import { Input, type InputProps } from '@/components/ui/input';
import { maskPhone, maskPlate, maskZipCode, onlyDigits } from '@/lib/masks';

interface MaskedProps extends Omit<InputProps, 'value' | 'onChange' | 'type'> {
  value: string | null | undefined;
  onValueChange: (value: string) => void;
}

export function PhoneInput({ value, onValueChange, ...props }: MaskedProps) {
  return (
    <Input
      icon="lucide:phone"
      {...props}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      placeholder="(00) 00000-0000"
      value={maskPhone(value ?? '')}
      onChange={(event) => onValueChange(onlyDigits(event.target.value).slice(0, 13))}
    />
  );
}

export function ZipCodeInput({ value, onValueChange, ...props }: MaskedProps) {
  return (
    <Input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="postal-code"
      placeholder="00000-000"
      value={maskZipCode(value ?? '')}
      onChange={(event) => onValueChange(onlyDigits(event.target.value).slice(0, 8))}
      className="font-mono"
    />
  );
}

export function PlateInput({ value, onValueChange, ...props }: MaskedProps) {
  return (
    <Input
      {...props}
      type="text"
      autoCapitalize="characters"
      autoComplete="off"
      spellCheck={false}
      placeholder="ABC1D23"
      value={value ?? ''}
      onChange={(event) => onValueChange(maskPlate(event.target.value))}
      className="font-mono tracking-wider uppercase"
    />
  );
}
