import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { EditProposal } from './edit-proposal';

export const metadata: Metadata = { title: 'Editar proposta' };

export default function EditProposalPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <EditProposal />
    </Suspense>
  );
}
