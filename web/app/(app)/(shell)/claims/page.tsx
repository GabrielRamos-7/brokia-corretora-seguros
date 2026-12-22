import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { ClaimsList } from './claims-list';

export const metadata: Metadata = { title: 'Sinistros' };

export default function ClaimsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <ClaimsList />
    </Suspense>
  );
}
