import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { PartnersList } from '@/components/domain/partners/partners-list';

export const metadata: Metadata = { title: 'Agentes' };

export default function AgentsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <PartnersList kind="AGENT" />
    </Suspense>
  );
}
