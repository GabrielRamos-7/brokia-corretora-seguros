import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { CrmScreen } from './crm-screen';

export const metadata: Metadata = { title: 'CRM' };

export default function CrmPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <CrmScreen />
    </Suspense>
  );
}
