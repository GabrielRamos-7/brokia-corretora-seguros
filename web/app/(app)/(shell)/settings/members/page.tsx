import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { MembersSettings } from './members-settings';

export const metadata: Metadata = { title: 'Membros' };

export default function MembersSettingsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <MembersSettings />
    </Suspense>
  );
}
