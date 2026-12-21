import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { LinesList } from './lines-list';

export const metadata: Metadata = { title: 'Ramos' };

export default function LinesPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <LinesList />
    </Suspense>
  );
}
