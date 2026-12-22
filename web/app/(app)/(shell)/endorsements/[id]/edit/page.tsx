import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { EditEndorsement } from './edit-endorsement';

export const metadata: Metadata = { title: 'Editar endosso' };

export default function EditEndorsementPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <EditEndorsement />
    </Suspense>
  );
}
