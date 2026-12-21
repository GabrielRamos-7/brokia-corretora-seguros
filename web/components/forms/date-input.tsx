'use client';

// Data de calendário (PRD, seção 12.5): `input type="date"` nativo (seletor e teclado do sistema)
// com a caixa dos controles do DS. O valor é sempre `AAAA-MM-DD`; o navegador exibe dd/mm/aaaa
// em pt-BR. Funciona com `register` do React Hook Form (o `ref` chega pelas props no React 19).
import { Input, type InputProps } from '@/components/ui/input';

export type DateInputProps = Omit<InputProps, 'type'>;

export function DateInput({ className, ...props }: DateInputProps) {
  return <Input {...props} type="date" className={className ?? 'font-mono'} />;
}
