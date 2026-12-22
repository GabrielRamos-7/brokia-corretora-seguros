import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { PolicyDetail } from './policy-detail';

export const metadata: Metadata = { title: 'Apólice' };

export default function PolicyPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <PolicyDetail />
    </Suspense>
  );
}
