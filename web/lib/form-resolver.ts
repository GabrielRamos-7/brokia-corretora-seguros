// Resolver do React Hook Form a partir dos schemas de @brokia/shared (PRD, seção 12.1: o front
// repete só a validação de FORMATO). `clean` prepara os valores dos campos (ex.: '' → ausente)
// antes do schema, que é o mesmo da API.
import { zodResolver } from '@hookform/resolvers/zod';
import type { FieldValues, Resolver } from 'react-hook-form';
import { z } from 'zod';

export function formResolver<TValues extends FieldValues, TOutput = TValues>(
  schema: z.ZodType,
  clean?: (values: TValues) => unknown,
): Resolver<TValues, unknown, TOutput> {
  const effective = clean ? z.preprocess((v) => clean(v as TValues), schema) : schema;
  return zodResolver(effective as z.ZodType<TOutput, TValues>) as unknown as Resolver<
    TValues,
    unknown,
    TOutput
  >;
}

/** Troca strings vazias (ou só espaços) por `undefined` nas chaves indicadas. */
export function blankToUndefined<T extends Record<string, unknown>>(
  values: T,
  keys: readonly (keyof T)[],
): T {
  const out = { ...values };
  for (const key of keys) {
    const value = out[key];
    if (typeof value === 'string' && value.trim() === '') out[key] = undefined as T[keyof T];
  }
  return out;
}
