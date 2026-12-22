// Schemas de parâmetros reutilizados pelas rotas.
import { z } from 'zod';

/** :id de entidades de negócio (UUID v7). */
export const idParamsSchema = z.object({ id: z.uuid() }).strict();
export type IdParams = z.infer<typeof idParamsSchema>;

/** :id e :itemId (itens de proposta). */
export const itemParamsSchema = z.object({ id: z.uuid(), itemId: z.uuid() }).strict();
export type ItemParams = z.infer<typeof itemParamsSchema>;
