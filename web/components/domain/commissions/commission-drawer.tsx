'use client';

// Detalhe da comissão em gaveta: origem, base, taxa congelada, valor, retido e os repasses com o
// status de cada um. Tudo vem de GET /commissions/:id (a linha da lista aparece enquanto carrega).
import Link from 'next/link';
import {
  COMMISSION_SOURCE_LABELS,
  PARTNER_KIND_LABELS,
  type CommissionResponse,
} from '@brokia/shared';
import {
  CommissionKindBadge,
  CommissionStatusBadge,
  SplitStatusBadge,
} from '@/components/domain/status-badge';
import { Button } from '@/components/ui/button';
import { DetailList } from '@/components/ui/detail-list';
import { Drawer } from '@/components/ui/dialog';
import { useResourceDetail } from '@/hooks/use-resource';
import { formatDateOnly, formatDateTime, formatPercent } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';
import { Amount } from './amount';

export function CommissionDrawer({
  commission: row,
  canSettle,
  onSettle,
  onClose,
}: {
  commission: CommissionResponse;
  canSettle: boolean;
  onSettle: (commission: CommissionResponse) => void;
  onClose: () => void;
}) {
  const detail = useResourceDetail<CommissionResponse>(RESOURCES.commissions, row.id, {
    placeholder: row,
  });
  const c = detail.data ?? row;
  const origin = c.installment
    ? `Parcela ${c.installment.label} paga`
    : c.endorsement
      ? `Endosso ${c.endorsement.number} de restituição`
      : COMMISSION_SOURCE_LABELS[c.source];

  return (
    <Drawer
      open
      onClose={onClose}
      title={c.kind === 'REVERSAL' ? 'Estorno de comissão' : 'Comissão'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          {canSettle && c.status === 'PENDING' && (
            <Button variant="dark" icon="lucide:check" onClick={() => onSettle(c)}>
              Liquidar
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-3 rounded-tile bg-forest-950 p-5 text-white">
          <div className="flex flex-wrap items-center gap-2">
            <CommissionKindBadge kind={c.kind} />
            <CommissionStatusBadge status={c.status} />
          </div>
          <Amount value={c.amount} dark className="font-display text-3xl font-light" />
          <p className="text-sm text-forest-200">
            {formatPercent(c.ratePercent)} de <Amount value={c.baseAmount} dark /> · {origin}
          </p>
        </div>

        <DetailList
          columns={2}
          items={[
            {
              label: 'Apólice',
              value: (
                <Link
                  href={`/policies/${c.policy.id}?tab=commissions`}
                  className="font-mono text-emerald-700 hover:underline"
                >
                  {c.policy.policyNumber}
                </Link>
              ),
            },
            { label: 'Cliente', value: c.policy.client.name },
            { label: 'Seguradora', value: c.policy.insurer.name },
            { label: 'Ramo', value: c.policy.line.name },
            { label: 'Competência', value: formatDateOnly(c.competenceDate), mono: true },
            {
              label: 'Liquidada em',
              value: c.settledAt ? formatDateOnly(c.settledAt) : undefined,
              mono: true,
            },
            { label: 'Referência', value: c.settlementReference ?? undefined },
            { label: 'Repasses', value: <Amount value={c.splitsAmount} /> },
            { label: 'Retido pela corretora', value: <Amount value={c.retainedAmount} strong /> },
          ]}
        />

        {c.status === 'CANCELLED' && (
          <p className="rounded-2xl border border-danger-200 bg-danger-50 p-4 text-sm text-danger-700">
            Cancelada em {c.cancelledAt ? formatDateTime(c.cancelledAt) : '—'}: {c.cancelReason}
          </p>
        )}

        <section>
          <h3 className="mb-3 text-[10px] font-semibold tracking-widest text-forest-600 uppercase">
            Repasses
          </h3>
          {c.splits.length === 0 ? (
            <p className="text-sm text-forest-600">
              Sem repasses: a apólice não tem agente nem produtor com percentual.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-forest-900/5 rounded-tile border border-forest-900/5">
              {c.splits.map((split) => (
                <li key={split.id} className="flex items-start justify-between gap-4 p-4">
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="font-medium text-forest-950">{split.partner.name}</span>
                    <span className="text-xs text-forest-600">
                      {PARTNER_KIND_LABELS[split.partner.kind]} ·{' '}
                      {formatPercent(split.sharePercent)}
                      {split.paidAt && ` · pago em ${formatDateOnly(split.paidAt)}`}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <Amount value={split.amount} strong />
                    <SplitStatusBadge status={split.status} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Drawer>
  );
}
