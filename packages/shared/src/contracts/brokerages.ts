// Contratos do módulo brokerages (PRD, seções 8.1 e 9.2): planos, cadastro e corretora atual.
import { z } from 'zod';
import { PLAN_CODES } from '../plans.js';
import { isValidCnpj, normalizeCnpj } from '../validators/cnpj.js';
import {
  emailSchema,
  optionalDigits,
  optionalText,
  optionalUfSchema,
  passwordSchema,
  personNameSchema,
} from './common.js';

export const planCodeSchema = z.enum(PLAN_CODES);

export const planResponseSchema = z.object({
  code: planCodeSchema,
  name: z.string(),
  priceLabel: z.string(),
  enabled: z.boolean(),
  badge: z.string().nullable(),
  highlights: z.array(z.string()),
});
export type PlanResponse = z.infer<typeof planResponseSchema>;

export const cnpjSchema = z
  .string()
  .transform(normalizeCnpj)
  .refine(isValidCnpj, { message: 'CNPJ inválido.' });

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .nullable()
  .optional()
  .transform((value) => (value === '' ? null : value))
  .refine((value) => value == null || z.email().safeParse(value).success, {
    message: 'E-mail inválido.',
  });

/** Campos cadastrais editáveis da corretora (todos opcionais; razão social obrigatória no cadastro). */
const brokerageProfileFields = {
  tradeName: optionalText(150),
  susepCode: optionalText(30),
  email: optionalEmail,
  phone: optionalDigits(10, 13, 'Telefone inválido.'),
  zipCode: optionalDigits(8, 8, 'CEP inválido.'),
  street: optionalText(150),
  number: optionalText(20),
  complement: optionalText(100),
  district: optionalText(100),
  city: optionalText(100),
  state: optionalUfSchema,
};

export const legalNameSchema = z.string().trim().min(2).max(150);

export const signupBodySchema = z
  .object({
    name: personNameSchema,
    email: emailSchema,
    password: passwordSchema,
    brokerage: z
      .object({
        legalName: legalNameSchema,
        cnpj: cnpjSchema,
        ...brokerageProfileFields,
      })
      .strict(),
    plan: planCodeSchema,
    acceptTerms: z.literal(true, { error: 'É preciso aceitar os termos de uso.' }),
  })
  .strict();
export type SignupBody = z.infer<typeof signupBodySchema>;

/** PATCH /brokerages/current: sem `cnpj`, `plan` e `status` (o schema estrito recusa com 400). */
export const brokerageUpdateBodySchema = z
  .object({
    legalName: legalNameSchema.optional(),
    ...brokerageProfileFields,
  })
  .strict()
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'Informe ao menos um campo para alterar.',
  });
export type BrokerageUpdateBody = z.infer<typeof brokerageUpdateBodySchema>;

export const brokerageResponseSchema = z.object({
  id: z.uuid(),
  /** Nome exibido: nome fantasia ou, sem ele, a razão social. */
  name: z.string(),
  slug: z.string(),
  legalName: z.string(),
  tradeName: z.string().nullable(),
  cnpj: z.string(),
  susepCode: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  zipCode: z.string().nullable(),
  street: z.string().nullable(),
  number: z.string().nullable(),
  complement: z.string().nullable(),
  district: z.string().nullable(),
  city: z.string().nullable(),
  state: z.string().nullable(),
  plan: planCodeSchema,
  status: z.enum(['ACTIVE', 'SUSPENDED']),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type BrokerageResponse = z.infer<typeof brokerageResponseSchema>;
