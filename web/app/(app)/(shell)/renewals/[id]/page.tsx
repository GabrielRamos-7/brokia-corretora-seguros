import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { RenewalDetail } from './renewal-detail';

export const metadata: Metadata = { title: 'Renovação' };

export default function RenewalDetailPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <RenewalDetail />
    </Suspense>
  );
}
