import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { BrokerageAudit } from './brokerage-audit';

export const metadata: Metadata = { title: 'Auditoria' };

export default function AuditPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <BrokerageAudit />
    </Suspense>
  );
}
