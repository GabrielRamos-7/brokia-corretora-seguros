// Perguntas frequentes, chamada final e rodapé (visão "Overview" do DS). O acordeão usa
// <details> nativo com `name` (abrir um fecha os outros, como no DS), sem JavaScript: a página
// continua 100% estática e acessível pelo teclado.
import Link from 'next/link';
import { Brand } from '@/components/layout/brand';
import { ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { SectionLabel } from './section-label';

export const FAQ: Array<{ question: string; answer: string }> = [
  {
    question: 'Quanto custa usar a Brokia?',
    answer:
      'O plano Free custa R$ 0 por mês e libera todos os módulos durante o MVP, sem cartão de crédito. Os planos Pro e Enterprise aparecem como "Em breve" e ainda não podem ser contratados.',
  },
  {
    question: 'Os dados da minha corretora ficam separados das outras?',
    answer:
      'Sim. Cada corretora tem os próprios dados, isolados das demais em todas as consultas. Dentro dela, cada pessoa vê só o que o seu papel permite, e as ações importantes ficam registradas na auditoria.',
  },
  {
    question: 'Posso convidar a minha equipe?',
    answer:
      'Pode. O convite chega por e-mail e já define o papel: proprietário, administrador, gerente, operacional, agente ou produtor. Agentes e produtores enxergam apenas a própria carteira e os próprios repasses.',
  },
  {
    question: 'O que a inteligência artificial faz com os meus dados?',
    answer:
      'Ela resume clientes e apólices e responde perguntas no chat consultando os dados da corretora em modo somente leitura: a IA não cria, altera nem exclui registros. O uso tem limites diários.',
  },
  {
    question: 'Trabalho em mais de uma corretora. Preciso de outra conta?',
    answer:
      'Não. A mesma conta pode participar de várias corretoras, e você troca a corretora ativa pelo seletor no topo da tela, sem sair do sistema.',
  },
  {
    question: 'Preciso instalar alguma coisa?',
    answer:
      'Não. A Brokia roda no navegador, no computador ou no celular. As tarefas pesadas, como relatórios e e-mails, são processadas em segundo plano e você é avisado quando terminam.',
  },
];

export function LandingFaq() {
  return (
    <section
      id="perguntas"
      aria-labelledby="perguntas-titulo"
      className="relative scroll-mt-18 overflow-hidden border-t border-forest-900/5 bg-forest-50 py-24 md:py-32"
    >
      <div className="relative z-10 mx-auto max-w-400 px-6 md:px-12">
        <div className="mb-16 grid grid-cols-1 items-end gap-12 md:mb-20 lg:grid-cols-12 lg:gap-24">
          <div className="lg:col-span-5">
            <SectionLabel className="mb-6">Perguntas frequentes</SectionLabel>
            <p className="max-w-md text-base leading-relaxed text-forest-700 md:text-lg">
              O que as corretoras costumam perguntar antes de criar a conta.
            </p>
          </div>
          <div className="lg:col-span-7">
            <h2
              id="perguntas-titulo"
              className="font-display text-4xl leading-[0.95] font-light tracking-tighter text-balance text-forest-950 md:text-5xl lg:text-6xl"
            >
              Ficou alguma <span className="font-normal text-emerald-700">dúvida?</span>
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-24">
          <div className="flex flex-col lg:col-span-7">
            {FAQ.map((item, index) => (
              <details
                key={item.question}
                name="faq"
                open={index === 0}
                className="group border-b border-forest-900/10"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-7 text-left [&::-webkit-details-marker]:hidden">
                  <span className="font-display text-xl font-normal tracking-tight text-forest-950 transition-colors group-hover:text-emerald-800 md:text-2xl">
                    {item.question}
                  </span>
                  <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full border border-forest-900/10 text-forest-600 transition-all duration-300 group-hover:border-emerald-500/30 group-hover:bg-emerald-50 group-hover:text-emerald-700">
                    <Icon
                      name="lucide:plus"
                      size={20}
                      className="absolute transition-all duration-300 group-open:rotate-90 group-open:opacity-0"
                    />
                    <Icon
                      name="lucide:minus"
                      size={20}
                      className="absolute rotate-90 opacity-0 transition-all duration-300 group-open:rotate-0 group-open:opacity-100"
                    />
                  </span>
                </summary>
                <p className="pr-12 pb-8 text-base leading-relaxed text-forest-700">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>

          <aside className="lg:sticky lg:top-32 lg:col-span-5">
            <div className="relative overflow-hidden rounded-3xl bg-forest-950 p-8 text-white shadow-2xl shadow-forest-900/10 md:p-10">
              <div
                aria-hidden
                className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute -right-16 -bottom-24 size-72 rounded-full bg-emerald-500/20 blur-[90px]"
              />
              <span className="relative inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 backdrop-blur-md">
                <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
                <span className="text-[10px] font-bold tracking-widest text-white uppercase">
                  Plano Free
                </span>
              </span>
              <h3 className="relative mt-8 font-display text-3xl leading-tight font-light tracking-tight">
                Veja na prática com os dados da sua corretora.
              </h3>
              <p className="relative mt-4 text-sm leading-relaxed text-forest-300">
                O cadastro leva poucos minutos e você pode convidar a equipe em seguida.
              </p>
              <div className="relative mt-8 flex flex-wrap gap-3">
                <ButtonLink href="/signup" iconRight="lucide:arrow-right">
                  Criar conta
                </ButtonLink>
                <ButtonLink href="/login" variant="outline-dark">
                  Entrar
                </ButtonLink>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

export function LandingCta() {
  return (
    <section className="relative overflow-hidden border-t border-white/5 bg-forest-950 py-24 md:py-32">
      <div
        aria-hidden
        className="pointer-events-none absolute top-0 left-1/2 size-150 -translate-x-1/2 rounded-full bg-emerald-500/10 blur-[100px]"
      />
      <div className="relative z-10 mx-auto max-w-4xl px-6 text-center">
        <h2 className="mb-8 font-display text-5xl leading-[0.9] font-light tracking-tighter text-balance text-white md:text-6xl lg:text-7xl">
          Pronto para organizar <span className="font-normal text-emerald-400">a carteira?</span>
        </h2>
        <p className="mx-auto mb-10 max-w-2xl text-lg leading-relaxed text-forest-300 md:text-xl">
          Cadastre a corretora, reúna o dia a dia num só lugar e receba os avisos de renovação no
          tempo certo.
        </p>
        <Link
          href="/signup"
          className="inline-flex rounded-full bg-white px-8 py-4 text-sm font-medium text-forest-950 shadow-2xl shadow-white/10 transition-all duration-300 hover:scale-105 hover:shadow-emerald-500/30"
        >
          Cadastrar minha corretora
        </Link>
      </div>
    </section>
  );
}

const FOOTER_COLUMNS: Array<{ title: string; links: Array<{ href: string; label: string }> }> = [
  {
    title: 'Produto',
    links: [
      { href: '#como-funciona', label: 'Como funciona' },
      { href: '#recursos', label: 'Recursos' },
      { href: '#planos', label: 'Planos' },
      { href: '#perguntas', label: 'Perguntas' },
    ],
  },
  {
    title: 'Conta',
    links: [
      { href: '/signup', label: 'Criar conta' },
      { href: '/login', label: 'Entrar' },
      { href: '/forgot-password', label: 'Esqueci a senha' },
    ],
  },
];

export function LandingFooter() {
  return (
    <footer className="relative overflow-hidden bg-forest-50 px-6 pt-6 pb-12 md:px-12">
      <div className="relative mx-auto max-w-400 overflow-hidden rounded-card border border-forest-900/5 bg-white p-8 shadow-2xl shadow-forest-900/5 md:p-16">
        {/* Marca-d'água decorativa em SVG (não é texto de leitura; fica fora da checagem de contraste). */}
        <svg
          aria-hidden
          viewBox="0 0 1000 220"
          className="pointer-events-none absolute -bottom-[3%] left-1/2 z-0 w-[90%] -translate-x-1/2 select-none"
        >
          <text
            x="500"
            y="190"
            textAnchor="middle"
            className="fill-forest-900/[0.03] font-display text-[230px] font-bold tracking-tighter"
          >
            BROKIA
          </text>
        </svg>
        <div className="relative z-10 mb-16 grid grid-cols-1 gap-12 md:mb-20 lg:grid-cols-12 lg:gap-20">
          <div className="lg:col-span-5">
            <Brand className="mb-6" />
            <p className="max-w-md text-base leading-relaxed text-forest-700">
              Gestão para corretoras de seguros: clientes, apólices, renovações, comissões, CRM e IA
              em um só lugar.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 md:gap-12 lg:col-span-7">
            {FOOTER_COLUMNS.map((column) => (
              <nav key={column.title} aria-label={column.title}>
                <div className="mb-6 flex items-center gap-2">
                  <span aria-hidden className="size-1.5 rounded-full bg-emerald-500" />
                  <h2 className="font-display font-semibold tracking-tight text-forest-950">
                    {column.title}
                  </h2>
                </div>
                <ul className="space-y-3.5">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      {link.href.startsWith('#') ? (
                        <a
                          href={link.href}
                          className="text-sm font-medium text-forest-700 transition-colors hover:text-forest-950"
                        >
                          {link.label}
                        </a>
                      ) : (
                        <Link
                          href={link.href}
                          className="text-sm font-medium text-forest-700 transition-colors hover:text-forest-950"
                        >
                          {link.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <div className="relative z-10 flex flex-col items-center justify-between gap-4 border-t border-forest-900/5 pt-8 text-xs font-medium text-forest-600 md:flex-row">
          <p>© Brokia. Todos os direitos reservados.</p>
          <p>Feito para corretoras de seguros do Brasil.</p>
        </div>
      </div>
    </footer>
  );
}
