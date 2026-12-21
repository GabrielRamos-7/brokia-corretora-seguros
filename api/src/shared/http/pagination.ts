// Paginação e ordenação (PRD, seção 5.6): ?page=1&pageSize=20 (máx. 100) e ?sort=campo:direcao.
import { z } from 'zod';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Page<T> {
  data: T[];
  meta: PageMeta;
}

/** skip/take do Prisma a partir da página pedida. */
export function toSkipTake({ page, pageSize }: PaginationQuery): { skip: number; take: number } {
  return { skip: (page - 1) * pageSize, take: pageSize };
}

export function buildPage<T>(
  data: T[],
  total: number,
  { page, pageSize }: PaginationQuery,
): Page<T> {
  return { data, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
}

/** Schema de resposta paginada para documentação e serialização. */
export function pageResponseSchema<T extends z.ZodType>(item: T) {
  return z.object({
    data: z.array(item),
    meta: z.object({
      page: z.number().int(),
      pageSize: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  });
}

export type SortDirection = 'asc' | 'desc';
export interface Sort<F extends string> {
  field: F;
  direction: SortDirection;
}

/**
 * ?sort=campo:direcao com allowlist de campos por recurso. Padrão: createdAt:desc.
 * Ex.: sortQuerySchema(['createdAt', 'name'] as const)
 */
export function sortQuerySchema<const F extends readonly [string, ...string[]]>(
  fields: F,
  fallback: `${F[number]}:${SortDirection}` = `${fields[0]}:desc` as `${F[number]}:${SortDirection}`,
) {
  return z
    .string()
    .default(fallback)
    .transform((value, ctx): Sort<F[number]> => {
      const [field, direction = 'asc'] = value.split(':');
      if (!field || !fields.includes(field) || (direction !== 'asc' && direction !== 'desc')) {
        ctx.addIssue({
          code: 'custom',
          message: `Ordenação inválida. Use campo:asc ou campo:desc, com campo entre: ${fields.join(', ')}.`,
        });
        return z.NEVER;
      }
      return { field: field as F[number], direction };
    });
}
