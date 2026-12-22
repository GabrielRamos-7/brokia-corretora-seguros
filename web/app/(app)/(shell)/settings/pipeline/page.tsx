import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { PipelineSettings } from './pipeline-settings';

export const metadata: Metadata = { title: 'Etapas do CRM' };

export default function PipelineSettingsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <PipelineSettings />
    </Suspense>
  );
}
