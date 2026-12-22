import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { MySplits } from './my-splits';

export const metadata: Metadata = { title: 'Meus repasses' };

export default function MySplitsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <MySplits />
    </Suspense>
  );
}
