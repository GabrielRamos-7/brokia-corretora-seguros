import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { EndorsementsList } from './endorsements-list';

export const metadata: Metadata = { title: 'Endossos' };

export default function EndorsementsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <EndorsementsList />
    </Suspense>
  );
}
