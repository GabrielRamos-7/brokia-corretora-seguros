import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { NewEndorsement } from './new-endorsement';

export const metadata: Metadata = { title: 'Novo endosso' };

export default function NewEndorsementPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <NewEndorsement />
    </Suspense>
  );
}
