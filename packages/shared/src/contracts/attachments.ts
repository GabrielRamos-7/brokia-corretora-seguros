// Contratos do módulo attachments (PRD, seções 8.14 e 9.15). O upload é multipart
// (`ownerType`, `ownerId`, `file`); `storageKey` nunca sai na API.
import { z } from 'zod';

export const ATTACHMENT_OWNER_TYPES = ['CLIENT', 'PROPOSAL', 'POLICY', 'CLAIM'] as const;
export const attachmentOwnerTypeSchema = z.enum(ATTACHMENT_OWNER_TYPES);
export type AttachmentOwnerType = z.infer<typeof attachmentOwnerTypeSchema>;

export const ATTACHMENT_OWNER_TYPE_LABELS: Record<AttachmentOwnerType, string> = {
  CLIENT: 'Cliente',
  PROPOSAL: 'Proposta',
  POLICY: 'Apólice',
  CLAIM: 'Sinistro',
};

/** Limite padrão de tamanho (a API usa `ATTACHMENT_MAX_BYTES`). */
export const DEFAULT_ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

/**
 * Allowlist por extensão: o MIME gravado (canônico) e os MIME aceitos do navegador. A API ainda
 * confere a assinatura do conteúdo (magic bytes) ou, nos tipos texto, UTF-8 válido sem bytes nulos.
 */
export const ATTACHMENT_TYPES = {
  pdf: { mime: 'application/pdf', accepted: ['application/pdf'] },
  jpg: { mime: 'image/jpeg', accepted: ['image/jpeg'] },
  jpeg: { mime: 'image/jpeg', accepted: ['image/jpeg'] },
  png: { mime: 'image/png', accepted: ['image/png'] },
  webp: { mime: 'image/webp', accepted: ['image/webp'] },
  doc: { mime: 'application/msword', accepted: ['application/msword'] },
  docx: {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    accepted: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  },
  xls: { mime: 'application/vnd.ms-excel', accepted: ['application/vnd.ms-excel'] },
  xlsx: {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    accepted: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  },
  // O Windows com Excel instalado envia CSV como application/vnd.ms-excel.
  csv: { mime: 'text/csv', accepted: ['text/csv', 'application/csv', 'application/vnd.ms-excel'] },
  txt: { mime: 'text/plain', accepted: ['text/plain'] },
  xml: { mime: 'application/xml', accepted: ['application/xml', 'text/xml'] },
} as const satisfies Record<string, { mime: string; accepted: readonly string[] }>;
export type AttachmentExtension = keyof typeof ATTACHMENT_TYPES;

/** Valor do atributo `accept` de um `<input type="file">`. */
export const ATTACHMENT_ACCEPT = Object.keys(ATTACHMENT_TYPES)
  .map((ext) => `.${ext}`)
  .join(',');

/** Tipos que podem ser abertos no navegador (`?inline=true`). */
export const INLINE_ATTACHMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const attachmentListQuerySchema = z.object({
  ownerType: attachmentOwnerTypeSchema,
  ownerId: z.uuid(),
});
export type AttachmentListQuery = z.infer<typeof attachmentListQuerySchema>;

export const attachmentDownloadQuerySchema = z
  .object({
    inline: z
      .enum(['true', 'false'])
      .optional()
      .transform((value) => value === 'true'),
  })
  .strict();

export const attachmentResponseSchema = z.object({
  id: z.uuid(),
  ownerType: attachmentOwnerTypeSchema,
  ownerId: z.uuid(),
  originalName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  sha256: z.string(),
  uploadedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
  createdAt: z.iso.datetime(),
});
export type AttachmentResponse = z.infer<typeof attachmentResponseSchema>;
