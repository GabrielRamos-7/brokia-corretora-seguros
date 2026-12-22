import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { NewProposal } from './new-proposal';

export const metadata: Metadata = { title: 'Nova proposta' };

export default function NewProposalPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <NewProposal />
    </Suspense>
  );
}
