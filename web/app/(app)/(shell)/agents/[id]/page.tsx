import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { PartnerDetail } from '@/components/domain/partners/partner-detail';

export const metadata: Metadata = { title: 'Agente' };

export default function AgentPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <PartnerDetail kind="AGENT" />
    </Suspense>
  );
}
