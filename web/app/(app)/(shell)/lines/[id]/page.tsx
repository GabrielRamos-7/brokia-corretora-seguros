import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { LineDetail } from './line-detail';

export const metadata: Metadata = { title: 'Ramo' };

export default function LinePage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <LineDetail />
    </Suspense>
  );
}
