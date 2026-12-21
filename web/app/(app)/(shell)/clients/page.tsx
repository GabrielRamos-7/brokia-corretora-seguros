import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { ClientsList } from './clients-list';

export const metadata: Metadata = { title: 'Clientes' };

export default function ClientsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <ClientsList />
    </Suspense>
  );
}
