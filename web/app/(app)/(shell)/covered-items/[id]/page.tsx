import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { CoveredItemDetail } from './covered-item-detail';

export const metadata: Metadata = { title: 'Item coberto' };

export default function CoveredItemPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <CoveredItemDetail />
    </Suspense>
  );
}
