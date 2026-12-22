// Contratos das parcelas da apólice (PRD, seções 8.8.4 e 9.9).
import { z } from 'zod';
import { dateOnlySchema } from './common.js';

export const INSTALLMENT_STATUSES = ['PENDING', 'PAID', 'OVERDUE', 'CANCELLED'] as const;
export const installmentStatusSchema = z.enum(INSTALLMENT_STATUSES);
export type InstallmentStatus = z.infer<typeof installmentStatusSchema>;

export const INSTALLMENT_STATUS_LABELS: Record<InstallmentStatus, string> = {
  PENDING: 'Pendente',
  PAID: 'Paga',
  OVERDUE: 'Vencida',
  CANCELLED: 'Cancelada',
};

export const installmentParamsSchema = z.object({ id: z.uuid(), installmentId: z.uuid() }).strict();
export type InstallmentParams = z.infer<typeof installmentParamsSchema>;

export const installmentPayBodySchema = z.object({ paidAt: dateOnlySchema }).strict();
export type InstallmentPayBody = z.infer<typeof installmentPayBodySchema>;

export const installmentRevertBodySchema = z
  .object({ reason: z.string().trim().min(3).max(500) })
  .strict();
export type InstallmentRevertBody = z.infer<typeof installmentRevertBodySchema>;

export const installmentResponseSchema = z.object({
  id: z.uuid(),
  policyId: z.uuid(),
  endorsementId: z.uuid().nullable(),
  sequence: z.number().int(),
  label: z.string(),
  dueDate: z.iso.date(),
  amount: z.string(),
  netAmount: z.string(),
  status: installmentStatusSchema,
  paidAt: z.iso.date().nullable(),
  paidById: z.string().nullable(),
  /** Comissão regular da parcela (não cancelada), gerada no pagamento. */
  commissionId: z.uuid().nullable(),
});
export type InstallmentResponse = z.infer<typeof installmentResponseSchema>;
