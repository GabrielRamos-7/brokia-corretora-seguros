// Mapa único status → cor (PRD, seção 12.2): positivo emerald, neutro forest, atenção warning,
// negativo danger. Status desconhecido cai no neutro. O rótulo em pt-BR vem de quem chama.
import type { ReactNode } from 'react';
import { Badge, type BadgeTone } from '@/components/ui/badge';

const POSITIVE = ['ACTIVE', 'APPROVED', 'PAID', 'SETTLED', 'WON', 'COMPLETED', 'RENEWED'];
const NEUTRAL = ['DRAFT', 'PENDING', 'SENT', 'UNDER_ANALYSIS', 'EXPIRED', 'CLOSED', 'INACTIVE'];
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
