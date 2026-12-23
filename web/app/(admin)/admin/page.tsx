import type { Metadata } from 'next';
import { AdminOverview } from './admin-overview';

export const metadata: Metadata = { title: { absolute: 'Visão geral · Administração · Brokia' } };

export default function AdminPage() {
  return <AdminOverview />;
}
