import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { EndorsementDetail } from './endorsement-detail';

export const metadata: Metadata = { title: 'Endosso' };

export default function EndorsementDetailPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <EndorsementDetail />
    </Suspense>
  );
}
