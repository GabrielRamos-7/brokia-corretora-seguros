import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { EditClient } from './edit-client';

export const metadata: Metadata = { title: 'Editar cliente' };

export default function EditClientPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <EditClient />
    </Suspense>
  );
}
