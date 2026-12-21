import type { Metadata } from 'next';
import { NotificationCenter } from './notification-center';

export const metadata: Metadata = { title: 'Notificações' };

export default function NotificationsPage() {
  return <NotificationCenter />;
}
