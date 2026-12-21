import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DetailSkeleton } from '@/components/layout/detail-states';
import { ClientDetail } from './client-detail';

export const metadata: Metadata = { title: 'Cliente' };

export default function ClientPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <ClientDetail />
    </Suspense>
  );
}
