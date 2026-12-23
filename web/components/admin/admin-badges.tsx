// Selos da área do superadmin: status da corretora (ativa emerald, suspensa danger), plano e
// bloqueio de usuário. Seguem o mapa status → cor do DS (StatusBadge).
import {
  BROKERAGE_STATUS_LABELS,
  PLANS,
  type BrokerageStatus,
  type PlanCode,
} from '@brokia/shared';
import { StatusBadge } from '@/components/domain/status-badge';
import { Badge } from '@/components/ui/badge';

export function BrokerageStatusBadge({ status }: { status: BrokerageStatus }) {
  return (
    <StatusBadge status={status === 'ACTIVE' ? 'ACTIVE' : 'CANCELLED'}>
      {BROKERAGE_STATUS_LABELS[status]}
    </StatusBadge>
  );
}

export function planName(code: PlanCode): string {
  return PLANS.find((p) => p.code === code)?.name ?? code;
}

export function PlanBadge({ plan }: { plan: PlanCode }) {
  return <Badge tone={plan === 'FREE' ? 'forest' : 'emerald'}>{planName(plan)}</Badge>;
}
