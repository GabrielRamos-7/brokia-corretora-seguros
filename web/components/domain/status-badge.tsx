// Mapa único status → cor (PRD, seção 12.2): positivo emerald, neutro forest, atenção warning,
// negativo danger. Status desconhecido cai no neutro. O rótulo em pt-BR vem de quem chama ou dos
// atalhos por domínio abaixo (rótulos de @brokia/shared). `CONVERTED` (proposta que virou apólice)
// é desfecho positivo e entra no grupo emerald (documentado no DS, "Status badges"), assim como
// `ISSUED` (endosso emitido). `REQUESTED` (endosso solicitado) e `REPORTED` (sinistro comunicado)
// aguardam terceiros e ficam no neutro.
import type { ReactNode } from 'react';
import {
  CLAIM_STATUS_LABELS,
  COMMISSION_KIND_LABELS,
  COMMISSION_STATUS_LABELS,
  DEAL_STATUS_LABELS,
  ENDORSEMENT_STATUS_LABELS,
  INSTALLMENT_STATUS_LABELS,
  POLICY_STATUS_LABELS,
  PROPOSAL_STATUS_LABELS,
  RENEWAL_STATUS_LABELS,
  SPLIT_STATUS_LABELS,
  type ClaimStatus,
  type CommissionKind,
  type CommissionStatus,
  type DealStatus,
  type EndorsementStatus,
  type InstallmentStatus,
  type PolicyStatus,
  type ProposalStatus,
  type RenewalStatus,
  type SplitStatus,
} from '@brokia/shared';
import { Badge, type BadgeTone } from '@/components/ui/badge';

const POSITIVE = [
  'ACTIVE',
  'ISSUED',
  'APPROVED',
  'PAID',
  'SETTLED',
  'WON',
  'COMPLETED',
  'RENEWED',
  'CONVERTED',
];
const NEUTRAL = [
  'DRAFT',
  'PENDING',
  'SENT',
  'REQUESTED',
  'REPORTED',
  'UNDER_ANALYSIS',
  'EXPIRED',
  'CLOSED',
  'INACTIVE',
];
const ATTENTION = ['OVERDUE', 'PENDING_DOCUMENTS', 'IN_PROGRESS', 'PROCESSING'];
const NEGATIVE = ['CANCELLED', 'REJECTED', 'DENIED', 'LOST', 'FAILED', 'REVERSED', 'WITHDRAWN'];

const TONES: Record<string, BadgeTone> = Object.fromEntries([
  ...POSITIVE.map((s) => [s, 'emerald'] as const),
  ...NEUTRAL.map((s) => [s, 'forest'] as const),
  ...ATTENTION.map((s) => [s, 'warning'] as const),
  ...NEGATIVE.map((s) => [s, 'danger'] as const),
]);

export function statusTone(status: string): BadgeTone {
  return TONES[status] ?? 'forest';
}

export function StatusBadge({
  status,
  children,
  className,
}: {
  status: string;
  /** Rótulo exibido (pt-BR). */
  children: ReactNode;
  className?: string;
}) {
  const tone = statusTone(status);
  return (
    <Badge tone={tone} dot pulse={tone === 'warning'} className={className}>
      {children}
    </Badge>
  );
}

export function ProposalStatusBadge({ status }: { status: ProposalStatus }) {
  return <StatusBadge status={status}>{PROPOSAL_STATUS_LABELS[status]}</StatusBadge>;
}

/**
 * Status da apólice. Vigente com início no futuro aparece como "A iniciar" (só exibição, PRD
 * 8.8.1: não é um status). `today` é `AAAA-MM-DD` em São Paulo.
 */
export function PolicyStatusBadge({
  status,
  startDate,
  today,
}: {
  status: PolicyStatus;
  startDate?: string;
  today?: string;
}) {
  if (status === 'ACTIVE' && startDate && today && startDate > today) {
    return <StatusBadge status="PENDING">A iniciar</StatusBadge>;
  }
  return <StatusBadge status={status}>{POLICY_STATUS_LABELS[status]}</StatusBadge>;
}

export function InstallmentStatusBadge({ status }: { status: InstallmentStatus }) {
  return <StatusBadge status={status}>{INSTALLMENT_STATUS_LABELS[status]}</StatusBadge>;
}

export function EndorsementStatusBadge({ status }: { status: EndorsementStatus }) {
  return <StatusBadge status={status}>{ENDORSEMENT_STATUS_LABELS[status]}</StatusBadge>;
}

export function ClaimStatusBadge({ status }: { status: ClaimStatus }) {
  return <StatusBadge status={status}>{CLAIM_STATUS_LABELS[status]}</StatusBadge>;
}

export function RenewalStatusBadge({ status }: { status: RenewalStatus }) {
  return <StatusBadge status={status}>{RENEWAL_STATUS_LABELS[status]}</StatusBadge>;
}

export function CommissionStatusBadge({ status }: { status: CommissionStatus }) {
  return <StatusBadge status={status}>{COMMISSION_STATUS_LABELS[status]}</StatusBadge>;
}

/** Repasse: `REVERSED` (estornado) é negativo; `PAID` positivo; `PENDING` neutro. */
export function SplitStatusBadge({ status }: { status: SplitStatus }) {
  return <StatusBadge status={status}>{SPLIT_STATUS_LABELS[status]}</StatusBadge>;
}

/** Tipo da comissão/repasse: estorno em `danger` (valor negativo), regular neutro. */
export function CommissionKindBadge({ kind }: { kind: CommissionKind }) {
  return (
    <Badge tone={kind === 'REVERSAL' ? 'danger' : 'forest'}>{COMMISSION_KIND_LABELS[kind]}</Badge>
  );
}

/** Negociação: ganha emerald, perdida danger, aberta neutra (o status é o tipo da etapa). */
export function DealStatusBadge({ status }: { status: DealStatus }) {
  return <StatusBadge status={status}>{DEAL_STATUS_LABELS[status]}</StatusBadge>;
}
