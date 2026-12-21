import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { PartnerDetail } from '@/components/domain/partners/partner-detail';

export const metadata: Metadata = { title: 'Produtor' };

export default function ProducerPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <PartnerDetail kind="PRODUCER" />
    </Suspense>
  );
}
