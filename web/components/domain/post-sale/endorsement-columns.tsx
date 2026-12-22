// Colunas das listas de endossos (tela /endorsements e aba Endossos da apólice).
import { ENDORSEMENT_TYPE_LABELS, type EndorsementResponse } from '@brokia/shared';
import type { Column } from '@/components/data/data-table';
import { EndorsementStatusBadge } from '@/components/domain/status-badge';
import { cn } from '@/lib/cn';
import { formatDateOnly, formatSignedMoney } from '@/lib/format';

/**
 * Diferença de prêmio com sinal. Sobre claro: cobrança forest-950, restituição danger-700, zero
 * forest-600. Sobre forest-950 (`dark`): white, forest-200 e white/70 (contraste AA do DS).
 */
export function DeltaValue({ value, dark }: { value: string; dark?: boolean }) {
  const n = Number(value);
  const tone = dark
    ? n > 0
      ? 'text-white'
      : n < 0
        ? 'text-forest-200'
        : 'text-white/70'
    : n > 0
      ? 'text-forest-950'
      : n < 0
        ? 'text-danger-700'
        : 'text-forest-600';
  return (
    <span className={cn('font-mono whitespace-nowrap', tone)}>{formatSignedMoney(value)}</span>
  );
}

export function endorsementColumns({
  showPolicy,
}: {
  showPolicy: boolean;
}): Column<EndorsementResponse>[] {
  return [
    {
      key: 'number',
      header: 'Endosso',
      cell: (e) => (
        <span className="flex flex-col">
          <span className="whitespace-nowrap">
            Nº <span className="font-mono">{e.number}</span>
            {e.insurerEndorsementNumber && (
              <span className="ml-2 font-mono text-xs text-forest-600">
                {e.insurerEndorsementNumber}
              </span>
            )}
          </span>
          {showPolicy && (
            <span className="text-xs font-normal text-forest-600">
              <span className="font-mono">{e.policy.policyNumber}</span> · {e.policy.client.name}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'type',
      header: 'Tipo',
      cell: (e) => <span className="text-forest-800">{ENDORSEMENT_TYPE_LABELS[e.type]}</span>,
    },
    {
      key: 'effectiveDate',
      header: 'Efeito',
      hideBelow: 'lg',
      cell: (e) => (
        <span className="font-mono text-xs whitespace-nowrap">
          {formatDateOnly(e.effectiveDate)}
        </span>
      ),
    },
    {
      key: 'premiumDelta',
      header: 'Prêmio líquido',
      align: 'right',
      cell: (e) => <DeltaValue value={e.premiumDelta} />,
    },
    { key: 'status', header: 'Status', cell: (e) => <EndorsementStatusBadge status={e.status} /> },
  ];
}
