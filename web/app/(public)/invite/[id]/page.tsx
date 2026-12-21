import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthShell } from '@/components/layout/auth-shell';
import { Skeleton, SkeletonText } from '@/components/ui/skeleton';
import { InviteFlow } from './invite-flow';

export const metadata: Metadata = { title: 'Convite', robots: { index: false } };

export default function InvitePage() {
  return (
    <AuthShell
      eyebrow="Convite"
      title={
        <>
          Você foi <span className="text-emerald-600">convidado</span>
        </>
      }
    >
      <Suspense
        fallback={
          <div className="flex flex-col gap-6">
            <Skeleton className="h-32 rounded-tile" />
            <SkeletonText lines={3} />
          </div>
        }
      >
        <InviteFlow />
      </Suspense>
    </AuthShell>
  );
}
