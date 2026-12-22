import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { DealDetail } from './deal-detail';

export const metadata: Metadata = { title: 'Negociação' };

export default function DealPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <DealDetail />
    </Suspense>
  );
}
