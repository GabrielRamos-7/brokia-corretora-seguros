'use client';

// CPF/CNPJ com máscara na digitação (PRD, seção 12.5), inclusive CNPJ alfanumérico: os 12
// primeiros caracteres aceitam [0-9A-Z] e os 2 últimos são dígitos. Envia sem máscara.
import type { ChangeEvent } from 'react';
import { Input, type InputProps } from '@/components/ui/input';

export type DocumentKind = 'cnpj' | 'cpf';

function maskCnpj(raw: string): string {
  const chars = raw.toUpperCase().replace(/[^0-9A-Z]/g, '');
  let clean = '';
  for (const ch of chars) {
    if (clean.length >= 14) break;
    // Os dois últimos são dígitos verificadores (sempre numéricos).
    if (clean.length >= 12 && !/\d/.test(ch)) continue;
    clean += ch;
  }
  const parts = [
    clean.slice(0, 2),
    clean.slice(2, 5),
    clean.slice(5, 8),
    clean.slice(8, 12),
    clean.slice(12, 14),
  ];
  let out = parts[0]!;
  if (parts[1]) out += `.${parts[1]}`;
  if (parts[2]) out += `.${parts[2]}`;
  if (parts[3]) out += `/${parts[3]}`;
  if (parts[4]) out += `-${parts[4]}`;
  return out;
}

function maskCpf(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 11);
  let out = d.slice(0, 3);
  if (d.length > 3) out += `.${d.slice(3, 6)}`;
  if (d.length > 6) out += `.${d.slice(6, 9)}`;
  if (d.length > 9) out += `-${d.slice(9, 11)}`;
  return out;
}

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
  const masked = kind === 'cnpj' ? maskCnpj(value) : maskCpf(value);
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const next = kind === 'cnpj' ? maskCnpj(event.target.value) : maskCpf(event.target.value);
    onValueChange(unmaskDocument(next));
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
      value={masked}
      onChange={handleChange}
      className="font-mono tracking-wide"
    />
  );
}
