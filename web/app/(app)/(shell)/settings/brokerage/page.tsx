import type { Metadata } from 'next';
import { BrokerageSettings } from './brokerage-settings';

export const metadata: Metadata = { title: 'Dados da corretora' };

export default function BrokerageSettingsPage() {
  return <BrokerageSettings />;
}
