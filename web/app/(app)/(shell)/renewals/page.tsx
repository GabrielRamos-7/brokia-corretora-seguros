import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { RenewalsQueue } from './renewals-queue';

export const metadata: Metadata = { title: 'Renovações' };

export default function RenewalsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <RenewalsQueue />
    </Suspense>
  );
}
