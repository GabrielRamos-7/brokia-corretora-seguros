// Detalhes do item coberto por tipo (PRD, seção 8.6; D-100). Obrigatório só o que identifica o
// item; o resto é opcional e pode ser completado depois. Quando um campo vem, o formato é validado.
import { z } from 'zod';
import { cpfSchema, dateOnlySchema, optionalText, UF_CODES } from './contracts/common.js';
import { moneyStringSchema } from './contracts/coverages.js';

export const COVERED_ITEM_TYPES = [
  'VEHICLE',
  'PROPERTY',
  'TRAVEL',
  'LIFE',
  'EQUIPMENT',
  'CARGO',
  'LIABILITY',
  'OTHER',
] as const;
export const coveredItemTypeSchema = z.enum(COVERED_ITEM_TYPES);
export type CoveredItemType = z.infer<typeof coveredItemTypeSchema>;

export const COVERED_ITEM_TYPE_LABELS: Record<CoveredItemType, string> = {
  VEHICLE: 'Veículo',
  PROPERTY: 'Imóvel',
  TRAVEL: 'Viagem',
  LIFE: 'Vida',
  EQUIPMENT: 'Equipamento',
  CARGO: 'Carga',
  LIABILITY: 'Responsabilidade civil',
  OTHER: 'Outro',
};

/** Placa antiga (ABC1234) ou Mercosul (ABC1D23), sem hífen e em maiúsculas. */
export function normalizePlate(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}
const PLATE = /^[A-Z]{3}\d[A-Z0-9]\d{2}$/;
/** Chassi (VIN): 17 caracteres, sem I, O e Q. */
const CHASSIS = /^[A-HJ-NPR-Z0-9]{17}$/;

const requiredText = (max: number) => z.string().trim().min(1, 'Required field.').max(max);

/** Ano de fabricação ou modelo: de 1900 até o ano seguinte ao atual. */
const yearSchema = z.coerce
  .number()
  .int()
  .min(1900, 'Invalid year.')
  .refine((year) => year <= new Date().getUTCFullYear() + 1, { message: 'Invalid year.' });

const optionalYear = yearSchema.nullable().optional();
const optionalDate = dateOnlySchema.nullable().optional();
const optionalMoney = moneyStringSchema.nullable().optional();

const plateSchema = z
  .string()
  .transform(normalizePlate)
  .refine((value) => PLATE.test(value), { message: 'Invalid plate.' });
const chassisSchema = z
  .string()
  .transform((value) => value.replace(/\s/g, '').toUpperCase())
  .refine((value) => CHASSIS.test(value), { message: 'Invalid chassis number.' });
const zipCodeSchema = z
  .string()
  .transform((value) => value.replace(/\D/g, ''))
  .refine((value) => value.length === 8, { message: 'Invalid zip code.' });

/** Texto opcional vazio é descartado (fica ausente). */
const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;
const opt = <T extends z.ZodType>(schema: T) => z.preprocess(blankToUndefined, schema.optional());

export const vehicleDetailsSchema = z
  .object({
    plate: opt(plateSchema),
    chassis: opt(chassisSchema),
    brand: optionalText(60),
    model: optionalText(80),
    manufactureYear: optionalYear,
    modelYear: optionalYear,
    fipeCode: opt(
      z
        .string()
        .trim()
        .regex(/^\d{6}-\d$/, 'Invalid FIPE code.'),
    ),
    usage: z.enum(['PERSONAL', 'COMMERCIAL', 'APP_DRIVER']).nullable().optional(),
  })
  .strict()
  .refine((d) => Boolean(d.plate || d.chassis), {
    message: 'Provide the plate or the chassis number.',
    path: ['plate'],
  })
  .refine(
    (d) => d.manufactureYear == null || d.modelYear == null || d.modelYear >= d.manufactureYear,
    { message: 'The model year cannot be earlier than the manufacture year.', path: ['modelYear'] },
  );

export const propertyDetailsSchema = z
  .object({
    zipCode: zipCodeSchema,
    number: requiredText(20),
    street: optionalText(150),
    complement: optionalText(100),
    district: optionalText(100),
    city: optionalText(100),
    state: z
      .string()
      .trim()
      .toUpperCase()
      .refine((value) => (UF_CODES as readonly string[]).includes(value), {
        message: 'Invalid state (UF).',
      })
      .nullable()
      .optional(),
    propertyType: z.enum(['HOUSE', 'APARTMENT', 'COMMERCIAL', 'WAREHOUSE']).nullable().optional(),
    occupancy: z.enum(['OWNER', 'TENANT']).nullable().optional(),
  })
  .strict();

export const travelDetailsSchema = z
  .object({
    destination: requiredText(150),
    departureDate: optionalDate,
    returnDate: optionalDate,
    travelersCount: z.coerce.number().int().min(1).max(99).nullable().optional(),
  })
  .strict()
  .refine((d) => !d.departureDate || !d.returnDate || d.returnDate >= d.departureDate, {
    message: 'The return cannot be before the departure.',
    path: ['returnDate'],
  });

export const lifeDetailsSchema = z
  .object({
    insuredName: requiredText(150),
    insuredDocument: cpfSchema,
    birthDate: optionalDate,
  })
  .strict();

export const equipmentDetailsSchema = z
  .object({
    description: requiredText(200),
    brand: optionalText(60),
    serialNumber: optionalText(80),
    estimatedValue: optionalMoney,
  })
  .strict();

export const cargoDetailsSchema = z
  .object({
    description: requiredText(200),
    origin: optionalText(150),
    destination: optionalText(150),
    estimatedValue: optionalMoney,
  })
  .strict();

export const liabilityDetailsSchema = z
  .object({ description: requiredText(200), activity: optionalText(150) })
  .strict();

export const otherDetailsSchema = z.object({ description: requiredText(200) }).strict();

export const coveredItemDetailsSchemas = {
  VEHICLE: vehicleDetailsSchema,
  PROPERTY: propertyDetailsSchema,
  TRAVEL: travelDetailsSchema,
  LIFE: lifeDetailsSchema,
  EQUIPMENT: equipmentDetailsSchema,
  CARGO: cargoDetailsSchema,
  LIABILITY: liabilityDetailsSchema,
  OTHER: otherDetailsSchema,
} as const;

export type VehicleDetails = z.infer<typeof vehicleDetailsSchema>;
export type PropertyDetails = z.infer<typeof propertyDetailsSchema>;
export type TravelDetails = z.infer<typeof travelDetailsSchema>;
export type LifeDetails = z.infer<typeof lifeDetailsSchema>;
export type EquipmentDetails = z.infer<typeof equipmentDetailsSchema>;
export type CargoDetails = z.infer<typeof cargoDetailsSchema>;
export type LiabilityDetails = z.infer<typeof liabilityDetailsSchema>;
export type OtherDetails = z.infer<typeof otherDetailsSchema>;

export type CoveredItemDetails = {
  [T in CoveredItemType]: z.infer<(typeof coveredItemDetailsSchemas)[T]>;
}[CoveredItemType];

/** Valida e normaliza os detalhes do tipo informado. */
export function parseCoveredItemDetails(type: CoveredItemType, details: unknown) {
  return coveredItemDetailsSchemas[type].safeParse(details);
}

/**
 * Identificador normalizado para busca (PRD, seção 8.6): placa (ou chassi), CEP+número ou CPF
 * da vida; `null` nos demais tipos.
 */
export function coveredItemIdentifier(
  type: CoveredItemType,
  details: Record<string, unknown>,
): string | null {
  const text = (key: string) => {
    const value = details[key];
    return typeof value === 'string' && value !== '' ? value : null;
  };
  switch (type) {
    case 'VEHICLE':
      return text('plate') ?? text('chassis');
    case 'PROPERTY': {
      const zip = text('zipCode');
      const number = text('number');
      return zip && number ? `${zip}${number.replace(/\s/g, '').toUpperCase()}` : null;
    }
    case 'LIFE':
      return text('insuredDocument');
    default:
      return null;
  }
}
