// Peças reutilizadas pelos contratos dos módulos.
import { z } from 'zod';
import { isValidCnpj, normalizeCnpj } from '../validators/cnpj.js';
import { isValidCpf, normalizeCpf } from '../validators/cpf.js';

/** E-mail normalizado (sem espaços, minúsculas), como o Better Auth grava e compara. */
export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

/** Senha de login (PRD, seção 13.2): 10 a 128 caracteres. */
export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters.')
  .max(128, 'Password must be at most 128 characters.');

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
    message: 'Invalid state (UF).',
  });

export const messageResponseSchema = z.object({ message: z.string() });
export type MessageResponse = z.infer<typeof messageResponseSchema>;

/** Filtro de período `?from=AAAA-MM-DD&to=AAAA-MM-DD` (datas inclusivas). */
export const dateOnlySchema = z.iso.date();

/** Data de calendário opcional (`AAAA-MM-DD`); vazio vira `null`. */
export const optionalDateOnlySchema = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((value) => (value === '' ? null : value))
  .refine((value) => value == null || dateOnlySchema.safeParse(value).success, {
    message: 'Invalid date. Use YYYY-MM-DD.',
  });

/** CNPJ numérico ou alfanumérico, gravado sem máscara e em maiúsculas. */
export const cnpjSchema = z
  .string()
  .transform(normalizeCnpj)
  .refine(isValidCnpj, { message: 'Invalid CNPJ.' });

/** CPF, gravado só com dígitos. */
export const cpfSchema = z
  .string()
  .transform(normalizeCpf)
  .refine(isValidCpf, { message: 'Invalid CPF.' });

/** E-mail opcional: vazio vira `null`; ausente fica `undefined` (não altera em PATCH). */
export const optionalEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .nullable()
  .optional()
  .transform((value) => (value === '' ? null : value))
  .refine((value) => value == null || z.email().safeParse(value).success, {
    message: 'Invalid email.',
  });

/** Status de cadastros (clientes, seguradoras, ramos, coberturas, parceiros e itens). */
export const RECORD_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export const recordStatusSchema = z.enum(RECORD_STATUSES);
export type RecordStatus = z.infer<typeof recordStatusSchema>;

export const RECORD_STATUS_LABELS: Record<RecordStatus, string> = {
  ACTIVE: 'Ativo',
  INACTIVE: 'Inativo',
};

/** Pessoa física ou jurídica. */
export const PERSON_TYPES = ['INDIVIDUAL', 'COMPANY'] as const;
export const personTypeSchema = z.enum(PERSON_TYPES);
export type PersonType = z.infer<typeof personTypeSchema>;

export const PERSON_TYPE_LABELS: Record<PersonType, string> = {
  INDIVIDUAL: 'Pessoa física',
  COMPANY: 'Pessoa jurídica',
};

/**
 * CPF (pessoa física) ou CNPJ (jurídica), sem máscara. Devolve o documento normalizado ou `null`
 * quando é inválido para o tipo.
 */
export function normalizeDocument(type: PersonType, value: string): string | null {
  if (type === 'INDIVIDUAL') {
    const cpf = normalizeCpf(value);
    return isValidCpf(cpf) ? cpf : null;
  }
  const cnpj = normalizeCnpj(value);
  return isValidCnpj(cnpj) ? cnpj : null;
}

/** Percentual em string (`"15.00"`), com até 2 casas, entre `min` e 100 (PRD, seção 5.6). */
export function percentSchema(min = 0, message?: string) {
  return z
    .string()
    .trim()
    .regex(/^\d{1,3}(\.\d{1,2})?$/, 'Provide a percentage with up to 2 decimal places.')
    .refine((value) => Number(value) >= min && Number(value) <= 100, {
      message: message ?? `The percentage must be between ${min} and 100.`,
    });
}

/** Observações livres. */
export const optionalNotesSchema = optionalText(5000);

/** Endereço opcional, comum a clientes e corretora. */
export const addressFields = {
  zipCode: optionalDigits(8, 8, 'Invalid zip code.'),
  street: optionalText(150),
  number: optionalText(20),
  complement: optionalText(100),
  district: optionalText(100),
  city: optionalText(100),
  state: optionalUfSchema,
};

/** Telefone opcional (10 a 13 dígitos depois de remover a máscara). */
export const optionalPhoneSchema = optionalDigits(10, 13, 'Invalid phone number.');

/** Corpo de PATCH precisa alterar algo. */
export function hasSomeField(body: Record<string, unknown>): boolean {
  return Object.values(body).some((value) => value !== undefined);
}
