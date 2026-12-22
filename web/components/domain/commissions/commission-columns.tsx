// Colunas das listas de comissões e repasses (tela /commissions, /my-splits e aba Comissões da
// apólice). Valores, percentuais e retido vêm prontos da API.
import Link from 'next/link';
import {
  COMMISSION_SOURCE_LABELS,
  PARTNER_KIND_LABELS,
  type CommissionResponse,
  type SplitResponse,
} from '@brokia/shared';
import type { Column } from '@/components/data/data-table';
import {
  CommissionKindBadge,
  CommissionStatusBadge,
  SplitStatusBadge,
} from '@/components/domain/status-badge';
import { Badge } from '@/components/ui/badge';
import { formatDateOnly, formatPercent } from '@/lib/format';
import { Amount } from './amount';

function PolicyCell({
  policy,
  link = true,
}: {
  policy: CommissionResponse['policy'];
  link?: boolean;
}) {
  return (
    <span className="flex flex-col">
      {link ? (
        <Link
          href={`/policies/${policy.id}?tab=commissions`}
          className="font-mono whitespace-nowrap hover:text-emerald-700"
        >
          {policy.policyNumber}
        </Link>
      ) : (
        <span className="font-mono whitespace-nowrap">{policy.policyNumber}</span>
      )}
      <span className="text-xs text-forest-600">{policy.client.name}</span>
    </span>
  );
}

export function commissionColumns({ withPolicy = true } = {}): Column<CommissionResponse>[] {
  return [
    {
      key: 'competenceDate',
      header: 'Competência',
      sortField: 'competenceDate',
      cell: (c) => (
        <span className="font-mono whitespace-nowrap">{formatDateOnly(c.competenceDate)}</span>
      ),
    },
    ...(withPolicy
      ? [
          {
            key: 'policy',
            header: 'Apólice · cliente',
            cell: (c: CommissionResponse) => <PolicyCell policy={c.policy} />,
          },
          {
            key: 'insurer',
            header: 'Seguradora · ramo',
            hideBelow: '2xl' as const,
            cell: (c: CommissionResponse) => (
              <span className="flex flex-col">
                <span className="text-forest-800">{c.policy.insurer.name}</span>
                <span className="text-xs text-forest-600">{c.policy.line.name}</span>
              </span>
            ),
          },
        ]
      : []),
    {
      key: 'source',
      header: 'Origem',
      hideBelow: 'lg',
      cell: (c) => (
        <span className="flex flex-col items-start gap-1">
          <CommissionKindBadge kind={c.kind} />
          <span className="text-xs text-forest-600">
            {c.installment
              ? `Parcela ${c.installment.label}`
              : c.endorsement
                ? `Endosso ${c.endorsement.number}`
                : COMMISSION_SOURCE_LABELS[c.source]}
          </span>
        </span>
      ),
    },
    {
      key: 'base',
      header: 'Base · taxa',
      align: 'right',
      hideBelow: '2xl',
      cell: (c) => (
        <span className="flex flex-col items-end">
          <Amount value={c.baseAmount} />
          <span className="font-mono text-xs text-forest-600">{formatPercent(c.ratePercent)}</span>
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Comissão',
      align: 'right',
      sortField: 'amount',
      cell: (c) => <Amount value={c.amount} strong />,
    },
    {
      key: 'retained',
      header: 'Repasses · retido',
      align: 'right',
      hideBelow: '2xl',
      cell: (c) => (
        <span className="flex flex-col items-end">
          <Amount value={c.splitsAmount} />
          <Amount value={c.retainedAmount} className="text-xs" />
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (c) => (
        <span className="flex flex-col items-start gap-1">
          <CommissionStatusBadge status={c.status} />
          {c.settledAt && (
            <span className="font-mono text-xs text-forest-600">{formatDateOnly(c.settledAt)}</span>
          )}
        </span>
      ),
    },
  ];
}

/** Situação do repasse pendente: liberado (comissão liquidada) ou aguardando a seguradora. */
export function SplitAvailability({ split }: { split: SplitResponse }) {
  if (split.status !== 'PENDING') return null;
  if (split.kind === 'REVERSAL') return <Badge tone="danger">A descontar</Badge>;
  return split.commission.status === 'SETTLED' ? (
    <Badge tone="emerald">Liberado</Badge>
  ) : (
    // Rótulo curto para caber na coluna de status; o texto completo fica no title.
    <span title="Aguardando a seguradora pagar a comissão">
      <Badge tone="warning" dot pulse>
        Aguardando
      </Badge>
    </span>
  );
}

/** Pode ser pago agora? (só leitura do status vindo da API; a regra final é da API). */
export function isPayable(split: SplitResponse): boolean {
  return (
    split.status === 'PENDING' &&
    (split.kind === 'REVERSAL' || split.commission.status === 'SETTLED')
  );
}

export function splitColumns({
  withPartner = true,
  withPolicy = true,
  linkPolicy = true,
} = {}): Column<SplitResponse>[] {
  return [
    {
      key: 'competenceDate',
      header: 'Competência',
      sortField: 'competenceDate',
      cell: (s) => (
        <span className="font-mono whitespace-nowrap">
          {formatDateOnly(s.commission.competenceDate)}
        </span>
      ),
    },
    ...(withPartner
      ? [
          {
            key: 'partner',
            header: 'Beneficiário',
            cell: (s: SplitResponse) => (
              <span className="flex flex-col">
                <span className="text-forest-950">{s.partner.name}</span>
                <span className="text-xs text-forest-600">
                  {PARTNER_KIND_LABELS[s.partner.kind]}
                </span>
              </span>
            ),
          },
        ]
      : []),
    ...(withPolicy
      ? [
          {
            key: 'policy',
            header: 'Apólice · cliente',
            hideBelow: 'lg' as const,
            cell: (s: SplitResponse) => <PolicyCell policy={s.policy} link={linkPolicy} />,
          },
        ]
      : []),
    {
      key: 'kind',
      header: 'Tipo · percentual',
      hideBelow: '2xl',
      cell: (s) => (
        <span className="flex flex-col items-start gap-1">
          <CommissionKindBadge kind={s.kind} />
          <span className="font-mono text-xs text-forest-600">
            {formatPercent(s.sharePercent)} de <Amount value={s.commission.amount} />
          </span>
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Valor',
      align: 'right',
      sortField: 'amount',
      cell: (s) => <Amount value={s.amount} strong />,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (s) => (
        <span className="flex flex-col items-start gap-1">
          <SplitStatusBadge status={s.status} />
          <SplitAvailability split={s} />
          {s.paidAt && (
            <span className="font-mono text-xs text-forest-600">{formatDateOnly(s.paidAt)}</span>
          )}
        </span>
      ),
    },
  ];
}
