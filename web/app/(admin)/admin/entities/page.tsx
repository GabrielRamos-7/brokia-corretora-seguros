import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { EntitiesList } from './entities-list';

export const metadata: Metadata = { title: 'Entidades' };

export default function AdminEntitiesPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <EntitiesList />
    </Suspense>
  );
}
