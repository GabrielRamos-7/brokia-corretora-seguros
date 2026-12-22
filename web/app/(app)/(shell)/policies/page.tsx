import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { PoliciesList } from './policies-list';

export const metadata: Metadata = { title: 'Apólices' };

export default function PoliciesPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <PoliciesList />
    </Suspense>
  );
}
