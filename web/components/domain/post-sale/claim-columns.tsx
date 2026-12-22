// Colunas das listas de sinistros (tela /claims e abas Sinistros da apólice e do cliente).
import type { ClaimListItem } from '@brokia/shared';
import type { Column } from '@/components/data/data-table';
import { ClaimStatusBadge } from '@/components/domain/status-badge';
import { formatDateOnly, formatMoney } from '@/lib/format';

/** Valor mais avançado do sinistro: pago, senão aprovado, senão reclamado. */
function claimAmount(c: ClaimListItem): { label: string; value: string } | null {
  if (c.paidAmount) return { label: 'Pago', value: c.paidAmount };
  if (c.approvedAmount) return { label: 'Aprovado', value: c.approvedAmount };
  if (c.claimedAmount) return { label: 'Reclamado', value: c.claimedAmount };
  return null;
}

export function claimColumns({
  showClient,
  showPolicy,
}: {
  showClient: boolean;
  showPolicy: boolean;
}): Column<ClaimListItem>[] {
  return [
    {
      key: 'number',
      header: 'Sinistro',
      sortField: 'number',
      cell: (c) => (
        <span className="flex flex-col">
          <span className="font-mono whitespace-nowrap">{c.number}</span>
          {(showClient || showPolicy) && (
            <span className="text-xs font-normal text-forest-600">
              {showPolicy && <span className="font-mono">{c.policy.policyNumber}</span>}
              {showPolicy && showClient && ' · '}
              {showClient && c.client.name}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'item',
      header: 'Item coberto',
      cell: (c) => (
        <span className="flex flex-col">
          <span className="text-forest-800">{c.policyItem.coveredItem.description}</span>
          {c.policyItem.coveredItem.identifier && (
            <span className="font-mono text-xs text-forest-600">
              {c.policyItem.coveredItem.identifier}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'occurrenceDate',
      header: 'Ocorrência',
      sortField: 'occurrenceDate',
      hideBelow: 'lg',
      cell: (c) => (
        <span className="font-mono text-xs whitespace-nowrap">
          {formatDateOnly(c.occurrenceDate)}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Valor',
      align: 'right',
      cell: (c) => {
        const amount = claimAmount(c);
        return amount ? (
          <span className="flex flex-col items-end">
            <span className="font-mono whitespace-nowrap text-forest-950">
              {formatMoney(amount.value)}
            </span>
            <span className="text-[10px] font-semibold tracking-widest text-forest-600 uppercase">
              {amount.label}
            </span>
          </span>
        ) : (
          <span className="text-forest-500">—</span>
        );
      },
    },
    { key: 'status', header: 'Status', cell: (c) => <ClaimStatusBadge status={c.status} /> },
  ];
}
