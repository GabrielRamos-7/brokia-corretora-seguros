// Peças reutilizadas pelos contratos dos módulos.
import { z } from 'zod';

/** E-mail normalizado (sem espaços, minúsculas), como o Better Auth grava e compara. */
export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

/** Senha de login (PRD, seção 13.2): 10 a 128 caracteres. */
export const passwordSchema = z
  .string()
  .min(10, 'A senha deve ter no mínimo 10 caracteres.')
  .max(128, 'A senha deve ter no máximo 128 caracteres.');

/** Nome de pessoa: 2 a 120 caracteres. */
export const personNameSchema = z.string().trim().min(2).max(120);

/**
 * Texto opcional: vazio ou só espaços vira `null` (limpa o campo); ausente fica `undefined`
 * (não altera em PATCH).
 */
export function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => (value === '' ? null : value));
}

/** Texto opcional só com dígitos depois de remover máscara (CEP, telefone). */
export function optionalDigits(min: number, max: number, message: string) {
  return z
    .string()
    .nullable()
    .optional()
    .transform((value) => (value == null ? value : value.replace(/\D/g, '')))
    .refine(
      (value) => value == null || value === '' || (value.length >= min && value.length <= max),
      { message },
    )
    .transform((value) => (value === '' ? null : value));
}

export const UF_CODES = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
] as const;

/** UF opcional (aceita minúsculas). */
export const optionalUfSchema = z
  .string()
  .trim()
  .toUpperCase()
  .nullable()
  .optional()
  .transform((value) => (value === '' ? null : value))
  .refine((value) => value == null || (UF_CODES as readonly string[]).includes(value), {
    message: 'UF inválida.',
  });

export const messageResponseSchema = z.object({ message: z.string() });
export type MessageResponse = z.infer<typeof messageResponseSchema>;

/** Filtro de período `?from=AAAA-MM-DD&to=AAAA-MM-DD` (datas inclusivas). */
export const dateOnlySchema = z.iso.date();
