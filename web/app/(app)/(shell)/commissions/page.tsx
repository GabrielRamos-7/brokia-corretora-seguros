import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { CommissionsScreen } from './commissions-screen';

export const metadata: Metadata = { title: 'Comissões' };

export default function CommissionsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <CommissionsScreen />
    </Suspense>
  );
}
