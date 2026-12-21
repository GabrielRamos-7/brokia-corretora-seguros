// Status de cadastro (ativo/inativo) pelo mapa único de cores do StatusBadge.
import { RECORD_STATUS_LABELS, type RecordStatus } from '@brokia/shared';
import { StatusBadge } from './status-badge';

export function RecordStatusBadge({ status }: { status: RecordStatus }) {
  return <StatusBadge status={status}>{RECORD_STATUS_LABELS[status]}</StatusBadge>;
}
