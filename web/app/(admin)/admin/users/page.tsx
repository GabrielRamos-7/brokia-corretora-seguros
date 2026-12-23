import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListSkeleton } from '@/components/layout/detail-states';
import { UsersList } from './users-list';

export const metadata: Metadata = { title: 'Usuários' };

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <UsersList />
    </Suspense>
  );
}
