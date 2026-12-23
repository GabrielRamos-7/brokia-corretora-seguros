import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { BrokeragesList } from './brokerages-list';

export const metadata: Metadata = { title: 'Corretoras' };

export default function AdminBrokeragesPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <BrokeragesList />
    </Suspense>
  );
}
