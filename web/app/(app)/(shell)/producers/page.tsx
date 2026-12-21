import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { PartnersList } from '@/components/domain/partners/partners-list';

export const metadata: Metadata = { title: 'Produtores' };

export default function ProducersPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <PartnersList kind="PRODUCER" />
    </Suspense>
  );
}
