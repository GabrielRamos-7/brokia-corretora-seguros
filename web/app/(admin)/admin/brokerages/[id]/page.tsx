import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { BrokerageDetail } from './brokerage-detail';

export const metadata: Metadata = { title: 'Corretora' };

export default function AdminBrokeragePage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <BrokerageDetail />
    </Suspense>
  );
}
