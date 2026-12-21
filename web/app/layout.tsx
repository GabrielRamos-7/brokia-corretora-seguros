import type { Metadata } from 'next';
import { DM_Sans } from 'next/font/google';
import { Providers } from './providers';
import './globals.css';

// Única fonte web do DS (títulos); o texto usa a pilha do sistema. Auto-hospedada no build.
const dmSans = DM_Sans({
  variable: '--font-dm-sans',
  subsets: ['latin'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'Brokia', template: '%s · Brokia' },
  description:
    'Gestão para corretoras de seguros: clientes, apólices, renovações, comissões, CRM e IA em um só lugar.',
  applicationName: 'Brokia',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-BR" className={`${dmSans.variable} h-full`}>
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
