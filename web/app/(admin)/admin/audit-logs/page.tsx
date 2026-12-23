import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { PlatformAudit } from './platform-audit';

export const metadata: Metadata = { title: 'Auditoria' };

export default function AdminAuditLogsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <PlatformAudit />
    </Suspense>
  );
}
