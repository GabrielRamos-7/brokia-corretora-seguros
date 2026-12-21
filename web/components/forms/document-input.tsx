'use client';

// CPF/CNPJ com máscara na digitação (PRD, seção 12.5), inclusive CNPJ alfanumérico: os 12
// primeiros caracteres aceitam [0-9A-Z] e os 2 últimos são dígitos. Envia sem máscara.
import type { ChangeEvent } from 'react';
import { Input, type InputProps } from '@/components/ui/input';
import { maskCnpj, maskCpf } from '@/lib/masks';

export type DocumentKind = 'cnpj' | 'cpf';

/** Valor sem máscara (o que vai para a API). */
export function unmaskDocument(value: string): string {
  return value.replace(/[\s./-]/g, '').toUpperCase();
}

export interface DocumentInputProps extends Omit<InputProps, 'value' | 'onChange' | 'type'> {
  kind: DocumentKind;
  /** Valor sem máscara. */
  value: string;
  /** Recebe o valor sem máscara. */
  onValueChange: (value: string) => void;
}

export function DocumentInput({ kind, value, onValueChange, ...props }: DocumentInputProps) {
  const mask = kind === 'cnpj' ? maskCnpj : maskCpf;
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onValueChange(unmaskDocument(mask(event.target.value)));
  };
  return (
    <Input
      {...props}
      type="text"
      inputMode={kind === 'cpf' ? 'numeric' : 'text'}
      autoCapitalize="characters"
      autoComplete="off"
      spellCheck={false}
      placeholder={kind === 'cnpj' ? '00.000.000/0000-00' : '000.000.000-00'}
      value={mask(value)}
      onChange={handleChange}
      className="font-mono tracking-wide"
    />
  );
}
