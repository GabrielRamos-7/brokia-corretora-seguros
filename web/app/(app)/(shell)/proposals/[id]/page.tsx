import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { ProposalDetail } from './proposal-detail';

export const metadata: Metadata = { title: 'Proposta' };

export default function ProposalPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <ProposalDetail />
    </Suspense>
  );
}
