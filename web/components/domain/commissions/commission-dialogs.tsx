'use client';

// Ações financeiras (PRD, seção 8.12): liquidar comissão (C9), pagar repasse (C10) e pagar em lote
// (C11). O front só valida o formato com os schemas de @brokia/shared; status, comissão liberada,
// beneficiário único e saldo do lote são decididos pela API, e o erro aparece no modal.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import {
  commissionSettleBodySchema,
  splitPayBatchBodySchema,
  splitPayBodySchema,
  type CommissionResponse,
  type SplitPayBatchResponse,
  type SplitResponse,
} from '@brokia/shared';
import { DateInput } from '@/components/forms/date-input';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { translateKnownMessage } from '@/lib/api-messages';
import { formatDateOnly, formatMoneyNegative, todayDateOnly } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';
import { Amount } from './amount';

/** Comissões, repasses e apólices mudam juntos (aba Comissões da apólice). */
function useInvalidateFinance() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [RESOURCES.commissions, RESOURCES.commissionSplits].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
}

interface DateReferenceFormProps {
  title: string;
  description: ReactNode;
  dateLabel: string;
  submitLabel: string;
  submitIcon: 'lucide:check' | 'lucide:banknote' | 'lucide:check-check';
  /** Data mínima sugerida no seletor (a API valida). */
  min?: string;
  children?: ReactNode;
  pending: boolean;
  error: string | null;
  onSubmit: (values: { date: string; reference: string }) => void;
  onClose: () => void;
}

function DateReferenceDialog({
  title,
  description,
  dateLabel,
  submitLabel,
  submitIcon,
  min,
  children,
  pending,
  error,
  onSubmit,
  onClose,
}: DateReferenceFormProps) {
  const [date, setDate] = useState(todayDateOnly());
  const [reference, setReference] = useState('');
  const submit = () => onSubmit({ date, reference });

  return (
    <Dialog
      open
      size="sm"
      onClose={() => {
        if (!pending) onClose();
      }}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Voltar
          </Button>
          <Button variant="dark" icon={submitIcon} loading={pending} onClick={submit}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {children}
        <Field label={dateLabel} error={error ?? undefined}>
          <DateInput
            value={date}
            min={min}
            max={todayDateOnly()}
            onChange={(event) => setDate(event.target.value)}
          />
        </Field>
        <Field label="Referência" optional hint="Extrato, comprovante, PIX ou número do lote.">
          <Input
            value={reference}
            maxLength={100}
            onChange={(event) => setReference(event.target.value)}
          />
        </Field>
      </form>
    </Dialog>
  );
}

function firstIssue(issues: { message: string }[]): string {
  return translateKnownMessage(issues[0]?.message ?? 'Valor inválido.');
}

// ---------- Liquidar comissão (C9) ----------

export function SettleCommissionDialog({
  commission,
  onClose,
}: {
  commission: CommissionResponse;
  onClose: () => void;
}) {
  const invalidate = useInvalidateFinance();
  const [error, setError] = useState<string | null>(null);
  const reversal = commission.kind === 'REVERSAL';
  const mutation = useMutation({
    mutationFn: (body: unknown) =>
      api<CommissionResponse>(`/commissions/${commission.id}/settle`, { method: 'POST', body }),
    onSuccess: async () => {
      await invalidate();
      toast.success(
        reversal
          ? `Estorno de ${formatMoneyNegative(commission.amount)} liquidado.`
          : `Comissão de ${formatMoneyNegative(commission.amount)} liquidada. Os repasses estão liberados.`,
      );
      onClose();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <DateReferenceDialog
      title={reversal ? 'Liquidar estorno' : 'Liquidar comissão'}
      description={
        <>
          {reversal ? 'Estorno' : 'Comissão'} de <Amount value={commission.amount} strong /> da
          apólice{' '}
          <span className="font-mono text-forest-950">{commission.policy.policyNumber}</span>,
          competência <span className="font-mono">{formatDateOnly(commission.competenceDate)}</span>
          .{' '}
          {reversal
            ? 'Confirme que a seguradora debitou o valor.'
            : 'Confirme que a seguradora pagou a corretagem: os repasses ficam liberados.'}
        </>
      }
      dateLabel={reversal ? 'Data do débito' : 'Data do recebimento'}
      submitLabel="Liquidar"
      submitIcon="lucide:check"
      min={commission.competenceDate}
      pending={mutation.isPending}
      error={error}
      onClose={onClose}
      onSubmit={({ date, reference }) => {
        const parsed = commissionSettleBodySchema.safeParse({
          settledAt: date,
          reference: reference || undefined,
        });
        if (!parsed.success) return setError(firstIssue(parsed.error.issues));
        setError(null);
        mutation.mutate(parsed.data);
      }}
    />
  );
}

// ---------- Pagar repasse (C10) ----------

export function PaySplitDialog({ split, onClose }: { split: SplitResponse; onClose: () => void }) {
  const invalidate = useInvalidateFinance();
  const [error, setError] = useState<string | null>(null);
  const reversal = split.kind === 'REVERSAL';
  const mutation = useMutation({
    mutationFn: (body: unknown) =>
      api<SplitResponse>(`/commission-splits/${split.id}/pay`, { method: 'POST', body }),
    onSuccess: async () => {
      await invalidate();
      toast.success(
        reversal
          ? `Estorno de ${formatMoneyNegative(split.amount)} descontado de ${split.partner.name}.`
          : `Repasse de ${formatMoneyNegative(split.amount)} pago a ${split.partner.name}.`,
      );
      onClose();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <DateReferenceDialog
      title={reversal ? 'Descontar estorno' : 'Pagar repasse'}
      description={
        <>
          {reversal ? 'Estorno' : 'Repasse'} de <Amount value={split.amount} strong /> para{' '}
          <b className="font-medium text-forest-950">{split.partner.name}</b>, da apólice{' '}
          <span className="font-mono text-forest-950">{split.policy.policyNumber}</span>.{' '}
          {reversal && 'Registre quando o valor for descontado ou recuperado do beneficiário.'}
        </>
      }
      dateLabel={reversal ? 'Data do desconto' : 'Data do pagamento'}
      submitLabel={reversal ? 'Registrar desconto' : 'Registrar pagamento'}
      submitIcon="lucide:banknote"
      pending={mutation.isPending}
      error={error}
      onClose={onClose}
      onSubmit={({ date, reference }) => {
        const parsed = splitPayBodySchema.safeParse({
          paidAt: date,
          reference: reference || undefined,
        });
        if (!parsed.success) return setError(firstIssue(parsed.error.issues));
        setError(null);
        mutation.mutate(parsed.data);
      }}
    />
  );
}

// ---------- Pagar em lote (C11) ----------

export function PayBatchDialog({
  ids,
  beneficiary,
  balance,
  onPaid,
  onClose,
}: {
  ids: string[];
  /** Nome do beneficiário, quando o lote é de um só (filtro ativo). */
  beneficiary?: string;
  /** Saldo calculado pela API para este conjunto (ausente na seleção livre). */
  balance?: string;
  onPaid: () => void;
  onClose: () => void;
}) {
  const invalidate = useInvalidateFinance();
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: (body: unknown) =>
      api<SplitPayBatchResponse>('/commission-splits/pay-batch', { method: 'POST', body }),
    onSuccess: async (result) => {
      await invalidate();
      toast.success(
        `${result.paid.length} ${result.paid.length === 1 ? 'repasse pago' : 'repasses pagos'}: total de ${formatMoneyNegative(result.total)}.`,
      );
      onPaid();
      onClose();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <DateReferenceDialog
      title="Pagar em lote"
      description={
        <>
          {ids.length} {ids.length === 1 ? 'repasse' : 'repasses'}
          {beneficiary && (
            <>
              {' '}
              de <b className="font-medium text-forest-950">{beneficiary}</b>
            </>
          )}
          . Estornos pendentes entram descontando. O pagamento é feito em uma única operação: se
          algum repasse não puder ser pago, nada é registrado.
        </>
      }
      dateLabel="Data do pagamento"
      submitLabel="Pagar lote"
      submitIcon="lucide:check-check"
      pending={mutation.isPending}
      error={error}
      onClose={onClose}
      onSubmit={({ date, reference }) => {
        const parsed = splitPayBatchBodySchema.safeParse({
          ids,
          paidAt: date,
          reference: reference || undefined,
        });
        if (!parsed.success) return setError(firstIssue(parsed.error.issues));
        setError(null);
        mutation.mutate(parsed.data);
      }}
    >
      {balance !== undefined ? (
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-forest-900/5 bg-forest-50 px-4 py-3">
          <span className="text-sm text-forest-700">Saldo a pagar</span>
          <Amount value={balance} strong className="text-lg" />
        </div>
      ) : (
        <p className="rounded-2xl border border-forest-900/5 bg-forest-50 px-4 py-3 text-sm leading-relaxed text-forest-700">
          O total do lote é apurado ao confirmar e aparece no aviso de sucesso. Um lote com saldo
          negativo é recusado.
        </p>
      )}
    </DateReferenceDialog>
  );
}
