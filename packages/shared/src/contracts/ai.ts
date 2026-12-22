// Contratos dos resumos com IA (PRD, seção 8.17). O resumo é gerado em segundo plano: o pedido
// responde 202 e o resultado chega pela notificação AI_SUMMARY_COMPLETED (ou AI_SUMMARY_FAILED).
// O estado atual do resumo vem no detalhe de cada registro (`aiSummary`, ver clients.ts).
import { z } from 'zod';

export const AI_SUMMARY_ENTITIES = ['CLIENT', 'PROPOSAL', 'POLICY', 'CLAIM', 'DEAL'] as const;
export const aiSummaryEntitySchema = z.enum(AI_SUMMARY_ENTITIES);
export type AiSummaryEntity = z.infer<typeof aiSummaryEntitySchema>;

export const AI_SUMMARY_ENTITY_LABELS: Record<AiSummaryEntity, string> = {
  CLIENT: 'cliente',
  PROPOSAL: 'proposta',
  POLICY: 'apólice',
  CLAIM: 'sinistro',
  DEAL: 'negociação',
};

export const AI_SUMMARY_STATUSES = ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'] as const;
export type AiSummaryStatus = (typeof AI_SUMMARY_STATUSES)[number];

/** Resposta do pedido de resumo (202). */
export const aiSummaryRequestedSchema = z.object({
  jobId: z.string(),
  status: z.literal('PENDING'),
});
export type AiSummaryRequested = z.infer<typeof aiSummaryRequestedSchema>;
