import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { ProposalsList } from './proposals-list';

export const metadata: Metadata = { title: 'Propostas' };

export default function ProposalsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <ProposalsList />
    </Suspense>
  );
}
