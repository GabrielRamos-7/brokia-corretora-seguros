import type { Metadata } from 'next';
import { NewClient } from './new-client';

export const metadata: Metadata = { title: 'Novo cliente' };

export default function NewClientPage() {
  return <NewClient />;
}
