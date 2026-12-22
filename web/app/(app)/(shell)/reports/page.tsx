import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { ReportsScreen } from './reports-screen';

export const metadata: Metadata = { title: 'Relatórios' };

export default function ReportsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <ReportsScreen />
    </Suspense>
  );
}
