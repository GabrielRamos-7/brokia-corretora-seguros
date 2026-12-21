// Schemas de parâmetros reutilizados pelas rotas.
import { z } from 'zod';

/** :id de entidades de negócio (UUID v7). */
export const idParamsSchema = z.object({ id: z.uuid() }).strict();
export type IdParams = z.infer<typeof idParamsSchema>;

/** Dono de um anexo: ?ownerType=CLIENT&ownerId=<uuid> (ou campos do multipart). */
export const attachmentOwnerTypeSchema = z.enum(['CLIENT', 'PROPOSAL', 'POLICY', 'CLAIM']);
export const ownerParamsSchema = z.object({
  ownerType: attachmentOwnerTypeSchema,
  ownerId: z.uuid(),
});
export type OwnerParams = z.infer<typeof ownerParamsSchema>;
