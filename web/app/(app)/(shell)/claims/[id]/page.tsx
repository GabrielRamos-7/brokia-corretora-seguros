import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { ClaimDetail } from './claim-detail';

export const metadata: Metadata = { title: 'Sinistro' };

export default function ClaimDetailPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <ClaimDetail />
    </Suspense>
  );
}
