import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { InsurersList } from './insurers-list';

export const metadata: Metadata = { title: 'Seguradoras' };

export default function InsurersPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <InsurersList />
    </Suspense>
  );
}
