// Landing (PRD, seções 12.2 e 12.4): estática (SSG), com metadados de SEO e Open Graph. Reproduz a
// visão "Overview" do DS: hero claro com brilhos em CSS (sem a cena WebGL), faixas escuras
// forest-950 com linhas de grade, cartões de vidro, pricing escuro com cartão em destaque, FAQ e
// rodapé. Os planos vêm de GET /plans no build, revalidados a cada hora (plans-data.ts).
import type { Metadata } from 'next';
import { FAQ, LandingCta, LandingFaq, LandingFooter } from '@/components/landing/landing-faq';
import { LandingHeader, LandingHero } from '@/components/landing/landing-hero';
import { LandingPricing } from '@/components/landing/landing-pricing';
import { FeaturesGrid, ModulesMarquee, ProcessBand } from '@/components/landing/landing-sections';
import { getPlans } from '@/components/landing/plans-data';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  keywords: [
    'corretora de seguros',
    'sistema para corretora',
    'gestão de apólices',
    'renovação de seguros',
    'comissões de seguros',
    'CRM para corretoras',
  ],
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    url: '/',
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: { card: 'summary_large_image', title: SITE_TITLE, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true },
};

/** Dados estruturados (schema.org) do produto e das perguntas frequentes. */
function StructuredData() {
  const data = [
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: SITE_NAME,
      url: SITE_URL,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      description: SITE_DESCRIPTION,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'BRL', name: 'Free' },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: FAQ.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer },
      })),
    },
  ];
  return (
    <script
      type="application/ld+json"
      // JSON estático montado aqui (sem dado de usuário); `<` escapado por precaução.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}

export default async function HomePage() {
  const plans = await getPlans();
  return (
    <div className="flex min-h-dvh flex-col bg-forest-50">
      <StructuredData />
      <a
        href="#conteudo"
        className="sr-only z-60 rounded-xl bg-forest-950 px-4 py-2 text-sm text-white focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
      >
        Pular para o conteúdo
      </a>
      <LandingHeader />
      <main id="conteudo" className="flex-1">
        <LandingHero />
        <ProcessBand />
        <FeaturesGrid />
        <ModulesMarquee />
        <LandingPricing plans={plans} />
        <LandingFaq />
        <LandingCta />
      </main>
      <LandingFooter />
    </div>
  );
}
