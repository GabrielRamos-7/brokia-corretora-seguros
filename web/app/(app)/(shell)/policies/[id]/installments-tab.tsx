'use client';

// Parcelas da apólice (PRD, seção 8.8.4): lista com vencimento, valor, líquido e status; registrar
// pagamento (pendente ou vencida) e desfazer pagamento (paga). Quem decide é a API: comissão já
// liquidada, apólice cancelada e data futura voltam como erro no modal.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  INSTALLMENT_STATUS_LABELS,
  installmentPayBodySchema,
  installmentRevertBodySchema,
  type InstallmentResponse,
  type InstallmentStatus,
  type PolicyResponse,
} from '@brokia/shared';
import { DateInput } from '@/components/forms/date-input';
import { InstallmentStatusBadge } from '@/components/domain/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { usePermissions } from '@/hooks/use-permissions';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { translateKnownMessage } from '@/lib/api-messages';
import { cn } from '@/lib/cn';
import { formatDateOnly, formatMoney, todayDateOnly } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

export function installmentsKey(policyId: string) {
  return [RESOURCES.policies, 'installments', policyId] as const;
}

export function useInstallments(policyId: string) {
  return useQuery({
    queryKey: installmentsKey(policyId),
    queryFn: ({ signal }) =>
      api<InstallmentResponse[]>(`/policies/${policyId}/installments`, { signal }),
  });
}

type Action = { kind: 'pay' | 'revert'; installment: InstallmentResponse } | null;

function ActionDialog({
  action,
  policyId,
  onClose,
}: {
  action: NonNullable<Action>;
  policyId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const isPay = action.kind === 'pay';
  const [value, setValue] = useState(isPay ? todayDateOnly() : '');
  const [error, setError] = useState<string | null>(null);
  const { installment } = action;

  const mutation = useMutation({
    mutationFn: (body: Record<string, string>) =>
      api<InstallmentResponse>(
        `/policies/${policyId}/installments/${installment.id}/${isPay ? 'pay' : 'revert-payment'}`,
        { method: 'POST', body },
      ),
    onSuccess: async () => {
      // A comissão nasce (ou é cancelada) junto com o pagamento.
      await Promise.all(
        [RESOURCES.policies, RESOURCES.commissions, RESOURCES.commissionSplits].map((name) =>
          queryClient.invalidateQueries({ queryKey: [name] }),
        ),
      );
      toast.success(
        isPay
          ? `Pagamento da parcela ${installment.label} registrado.`
          : `Pagamento da parcela ${installment.label} desfeito.`,
      );
      onClose();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const submit = () => {
    const parsed = isPay
      ? installmentPayBodySchema.safeParse({ paidAt: value })
      : installmentRevertBodySchema.safeParse({ reason: value });
    if (!parsed.success) {
      setError(translateKnownMessage(parsed.error.issues[0]?.message ?? 'Valor inválido.'));
      return;
    }
    setError(null);
    mutation.mutate(parsed.data as Record<string, string>);
  };

  return (
    <Dialog
      open
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      size="sm"
      title={isPay ? 'Registrar pagamento' : 'Desfazer pagamento'}
      description={
        <>
          Parcela <span className="font-mono text-forest-950">{installment.label}</span> de{' '}
          <span className="font-mono text-forest-950">{formatMoney(installment.amount)}</span>, com
          vencimento em <span className="font-mono">{formatDateOnly(installment.dueDate)}</span>.{' '}
          {isPay
            ? 'A comissão da parcela é gerada junto com o pagamento.'
            : 'A comissão pendente da parcela é cancelada e os repasses, estornados.'}
        </>
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            Voltar
          </Button>
          <Button
            variant={isPay ? 'dark' : 'danger'}
            icon={isPay ? 'lucide:check' : 'lucide:undo-2'}
            loading={mutation.isPending}
            onClick={submit}
          >
            {isPay ? 'Registrar pagamento' : 'Desfazer pagamento'}
          </Button>
        </>
      }
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {isPay ? (
          <Field label="Data do pagamento" error={error ?? undefined}>
            <DateInput
              value={value}
              max={todayDateOnly()}
              onChange={(event) => setValue(event.target.value)}
            />
          </Field>
        ) : (
          <Field label="Motivo" error={error ?? undefined}>
            <Textarea rows={3} value={value} onChange={(event) => setValue(event.target.value)} />
          </Field>
        )}
      </form>
    </Dialog>
  );
}

const SUMMARY_ORDER: InstallmentStatus[] = ['PAID', 'PENDING', 'OVERDUE', 'CANCELLED'];

export function InstallmentsTab({ policy }: { policy: PolicyResponse }) {
  const { can } = usePermissions();
  const installments = useInstallments(policy.id);
  const [action, setAction] = useState<Action>(null);
  const canPay = can('installment', 'pay') && policy.status !== 'CANCELLED';
  const rows = installments.data ?? [];

  // Só contagem por status (exibição); somas e saldos virão de relatórios da API.
  const counts = SUMMARY_ORDER.map((status) => ({
    status,
    count: rows.filter((r) => r.status === status).length,
  })).filter((c) => c.count > 0);

  return (
    <Card padding="none">
      <div className="p-6 pb-0 md:p-8 md:pb-0">
        <CardHeader
          title="Parcelas"
          description={
            counts.length > 0 ? (
              <span className="flex flex-wrap gap-x-4 gap-y-1">
                {counts.map((c) => (
                  <span key={c.status}>
                    <span className="font-mono text-forest-950">{c.count}</span>{' '}
                    {INSTALLMENT_STATUS_LABELS[c.status].toLowerCase()}
                    {c.count > 1 ? 's' : ''}
                  </span>
                ))}
              </span>
            ) : (
              'Plano de pagamento gerado com a apólice.'
            )
          }
        />
      </div>
      {installments.isPending ? (
        <div className="flex flex-col gap-3 p-6 md:p-8">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : installments.isError ? (
        <EmptyState
          icon="lucide:circle-alert"
          title="Não foi possível carregar as parcelas"
          description={errorMessage(installments.error)}
          action={
            <Button
              variant="secondary"
              icon="lucide:refresh-cw"
              onClick={() => installments.refetch()}
            >
              Tentar de novo
            </Button>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState icon="lucide:receipt" title="Nenhuma parcela" />
      ) : (
        <>
          {/* Tabela a partir de 768 px */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm" aria-label="Parcelas da apólice">
              <thead>
                <tr className="border-b border-forest-900/5">
                  {['Parcela', 'Vencimento', 'Valor', 'Líquido', 'Status', 'Pago em'].map(
                    (header, i) => (
                      <th
                        key={header}
                        scope="col"
                        className={cn(
                          'px-4 py-4 text-[10px] 2xl:px-6 font-semibold tracking-widest whitespace-nowrap text-forest-600 uppercase',
                          (i === 2 || i === 3) && 'text-right',
                        )}
                      >
                        {header}
                      </th>
                    ),
                  )}
                  <th scope="col" className="w-px px-4 py-4 whitespace-nowrap 2xl:px-6">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-forest-900/5">
                {rows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-forest-50">
                    <td className="px-4 py-4 whitespace-nowrap 2xl:px-6 font-mono font-medium text-forest-950">
                      {row.label}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap 2xl:px-6 font-mono text-forest-700">
                      {formatDateOnly(row.dueDate)}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap 2xl:px-6 text-right font-mono text-forest-950">
                      {formatMoney(row.amount)}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap 2xl:px-6 text-right font-mono text-forest-700">
                      {formatMoney(row.netAmount)}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap 2xl:px-6">
                      <InstallmentStatusBadge status={row.status} />
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap 2xl:px-6 font-mono text-forest-700">
                      {formatDateOnly(row.paidAt) || '—'}
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      <RowButtons row={row} canPay={canPay} onAction={setAction} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Cartões abaixo de 768 px */}
          <ul className="flex flex-col gap-3 p-3 md:hidden" aria-label="Parcelas da apólice">
            {rows.map((row) => (
              <li key={row.id} className="rounded-tile border border-forest-900/5 bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono font-medium text-forest-950">{row.label}</p>
                    <p className="font-mono text-xs text-forest-600">
                      vence {formatDateOnly(row.dueDate)}
                    </p>
                  </div>
                  <InstallmentStatusBadge status={row.status} />
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-3">
                  {[
                    ['Valor', formatMoney(row.amount)],
                    ['Líquido', formatMoney(row.netAmount)],
                    ['Pago em', formatDateOnly(row.paidAt) || '—'],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-[10px] font-semibold tracking-widest text-forest-600 uppercase">
                        {label}
                      </dt>
                      <dd className="mt-0.5 truncate font-mono text-sm text-forest-800">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-3 flex justify-end empty:hidden">
                  <RowButtons row={row} canPay={canPay} onAction={setAction} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {action && (
        <ActionDialog action={action} policyId={policy.id} onClose={() => setAction(null)} />
      )}
    </Card>
  );
}

function RowButtons({
  row,
  canPay,
  onAction,
}: {
  row: InstallmentResponse;
  canPay: boolean;
  onAction: (action: Action) => void;
}) {
  if (!canPay) return null;
  if (row.status === 'PENDING' || row.status === 'OVERDUE') {
    return (
      <Button
        variant="secondary"
        size="sm"
        icon="lucide:banknote"
        onClick={() => onAction({ kind: 'pay', installment: row })}
      >
        Registrar pagamento
      </Button>
    );
  }
  if (row.status === 'PAID') {
    return (
      <Button
        variant="ghost"
        size="sm"
        icon="lucide:undo-2"
        onClick={() => onAction({ kind: 'revert', installment: row })}
      >
        Desfazer
      </Button>
    );
  }
  return null;
}
