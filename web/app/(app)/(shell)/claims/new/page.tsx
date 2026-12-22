import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { NewClaim } from './new-claim';

export const metadata: Metadata = { title: 'Abrir sinistro' };

export default function NewClaimPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <NewClaim />
    </Suspense>
  );
}
