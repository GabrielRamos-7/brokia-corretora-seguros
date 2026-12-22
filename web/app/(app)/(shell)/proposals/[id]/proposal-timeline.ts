// Etapas da linha do tempo da proposta (PRD, seção 8.7.2) a partir dos dados da API: criação
// (`createdAt`), envio (`sentAt`), decisão (`decidedAt`) e o desfecho. Status sem data própria
// (em análise, cancelada, expirada, convertida) usam `updatedAt`, que é quando a proposta mudou
// pela última vez: depois desses status ela não é mais editada.
import type { ProposalResponse } from '@brokia/shared';
import type { TimelineStep } from '@/components/domain/status-timeline';
import { formatDateOnly, formatDateTime } from '@/lib/format';

const at = (value: string | null | undefined) => (value ? formatDateTime(value) : null);

export function proposalTimeline(p: ProposalResponse): TimelineStep[] {
  const steps: TimelineStep[] = [];
  const isDraft = p.status === 'DRAFT';
  steps.push({
    key: 'draft',
    label: isDraft ? 'Rascunho em preparação' : 'Rascunho criado',
    state: isDraft ? 'current' : 'done',
    date: at(p.createdAt),
  });

  const wasSent = !!p.sentAt;
  if (p.status === 'SENT') {
    steps.push({
      key: 'sent',
      label: 'Enviada à seguradora',
      state: 'current',
      date: at(p.sentAt),
    });
  } else if (wasSent) {
    steps.push({ key: 'sent', label: 'Enviada à seguradora', state: 'done', date: at(p.sentAt) });
  }

  if (p.status === 'UNDER_ANALYSIS') {
    steps.push({
      key: 'analysis',
      label: 'Em análise na seguradora',
      state: 'current',
      date: at(p.updatedAt),
    });
  }

  const approved =
    p.status === 'APPROVED' ||
    p.status === 'CONVERTED' ||
    (!!p.decidedAt && p.status !== 'REJECTED');
  if (approved) {
    steps.push({
      key: 'approved',
      label: 'Aprovada pela seguradora',
      state: 'done',
      date: at(p.decidedAt),
      description: p.insurerProposalNumber
        ? `Nº na seguradora: ${p.insurerProposalNumber}`
        : undefined,
    });
  }

  switch (p.status) {
    case 'DRAFT':
      steps.push({ key: 'sent', label: 'Envio à seguradora', state: 'upcoming' });
      steps.push({ key: 'decision', label: 'Decisão da seguradora', state: 'upcoming' });
      steps.push({ key: 'policy', label: 'Apólice gerada', state: 'upcoming' });
      break;
    case 'SENT':
    case 'UNDER_ANALYSIS':
      steps.push({ key: 'decision', label: 'Decisão da seguradora', state: 'upcoming' });
      steps.push({ key: 'policy', label: 'Apólice gerada', state: 'upcoming' });
      break;
    case 'APPROVED':
      steps.push({ key: 'policy', label: 'Aguardando a apólice', state: 'current' });
      break;
    case 'CONVERTED':
      steps.push({ key: 'policy', label: 'Apólice gerada', state: 'done', date: at(p.updatedAt) });
      break;
    case 'REJECTED':
      steps.push({
        key: 'rejected',
        label: 'Recusada pela seguradora',
        state: 'failed',
        date: at(p.decidedAt),
        description: p.rejectionReason,
      });
      break;
    case 'CANCELLED':
      steps.push({
        key: 'cancelled',
        label: 'Cancelada',
        state: 'failed',
        date: at(p.updatedAt),
        description: p.cancellationReason,
      });
      break;
    case 'EXPIRED':
      steps.push({
        key: 'expired',
        label: 'Expirada',
        state: 'failed',
        date: at(p.updatedAt),
        description: p.validUntil
          ? `A validade terminou em ${formatDateOnly(p.validUntil)}.`
          : undefined,
      });
      break;
  }
  return steps;
}
