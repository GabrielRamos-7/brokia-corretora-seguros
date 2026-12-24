import { defineConfig } from 'vitepress';
import { withMermaid } from 'vitepress-plugin-mermaid';

const config = withMermaid(
  defineConfig({
    lang: 'pt-BR',
    title: 'Brokia',
    description: 'Documentação técnica do Brokia',
    cleanUrls: true,
    themeConfig: {
      nav: [
        { text: 'Arquitetura', link: '/architecture/overview' },
        { text: 'Sprints', link: '/sprints/01' },
      ],
      sidebar: [
        {
          text: 'Arquitetura',
          items: [
            { text: 'Visão de serviços', link: '/architecture/overview' },
            { text: 'Camadas da API', link: '/architecture/layers' },
            { text: 'Modelo de dados', link: '/architecture/data-model' },
            { text: 'Multi-tenant', link: '/architecture/multi-tenant' },
            { text: 'Filas e jobs', link: '/architecture/queues' },
            { text: 'Autenticação e permissões', link: '/architecture/auth' },
            { text: 'IA: resumos e chat', link: '/architecture/ai' },
          ],
        },
        {
          text: 'Domínio',
          items: [
            { text: 'Onboarding, membros e convites', link: '/domain/onboarding' },
            { text: 'Cadastros', link: '/domain/registrations' },
            { text: 'Propostas, apólices e anexos', link: '/domain/proposals-policies' },
            { text: 'Pós-venda: endossos, sinistros e renovações', link: '/domain/post-sale' },
            { text: 'Comissões e repasses', link: '/domain/commissions' },
            { text: 'CRM', link: '/domain/crm' },
            { text: 'Dashboard e relatórios', link: '/domain/dashboard-reports' },
          ],
        },
        {
          text: 'API',
          items: [
            { text: 'Erros e idioma', link: '/api/errors' },
            { text: 'Notificações', link: '/api/notifications' },
          ],
        },
        {
          text: 'Operação',
          items: [
            { text: 'Administração da plataforma', link: '/operations/admin' },
            { text: 'Imagens Docker', link: '/operations/images' },
            { text: 'Infraestrutura (Swarm)', link: '/operations/infrastructure' },
          ],
        },
        {
          text: 'Frontend',
          items: [{ text: 'Design system', link: '/frontend/design-system' }],
        },
        {
          text: 'Sprints',
          items: [
            { text: 'Sprint 1 — Fundação do monorepo', link: '/sprints/01' },
            { text: 'Sprint 2 — Núcleo da API e modelagem', link: '/sprints/02' },
            { text: 'Sprint 3 — Filas, worker, scheduler e e-mail', link: '/sprints/03' },
            { text: 'Sprint 4 — Autenticação e permissões', link: '/sprints/04' },
            { text: 'Sprint 5 — Onboarding, membros e notificações', link: '/sprints/05' },
            { text: 'Sprint 6 — Fundação visual, autenticação e shell', link: '/sprints/06' },
            { text: 'Sprint 7 — Cadastros', link: '/sprints/07' },
            { text: 'Sprint 9 — Propostas, apólices e anexos', link: '/sprints/09' },
            { text: 'Sprint 10 — Propostas, apólices e anexos (telas)', link: '/sprints/10' },
            { text: 'Sprint 11 — Endossos, sinistros e renovações', link: '/sprints/11' },
            { text: 'Sprint 12 — Endossos, sinistros e renovações (telas)', link: '/sprints/12' },
            { text: 'Sprint 13 — Comissões e repasses', link: '/sprints/13' },
            { text: 'Sprint 14 — Comissões e repasses (telas)', link: '/sprints/14' },
            { text: 'Sprint 15 — CRM', link: '/sprints/15' },
            { text: 'Sprint 16 — CRM (telas)', link: '/sprints/16' },
            { text: 'Sprint 17 — Dashboard e relatórios', link: '/sprints/17' },
            { text: 'Sprint 18 — Dashboard e relatórios (telas)', link: '/sprints/18' },
            { text: 'Sprint 19 — IA: resumos e chat', link: '/sprints/19' },
            { text: 'Sprint 20 — IA: resumos e chat (telas)', link: '/sprints/20' },
            { text: 'Sprint 21 — Administração e seed completo', link: '/sprints/21' },
            { text: 'Sprint 22 — Área administrativa, auditoria e landing', link: '/sprints/22' },
            { text: 'Sprint 23 — Imagens, entrypoints e stack do Swarm', link: '/sprints/23' },
          ],
        },
      ],
      outline: { label: 'Nesta página' },
      docFooter: { prev: 'Anterior', next: 'Próxima' },
      darkModeSwitchLabel: 'Aparência',
      returnToTopLabel: 'Voltar ao topo',
      sidebarMenuLabel: 'Menu',
    },
  }),
);

// O plugin pede ao Vite para pré-empacotar dependências internas do mermaid (dayjs, cytoscape...).
// Com o pnpm elas não ficam visíveis a partir de docs/, então são apontadas através do mermaid.
const include = config.vite?.optimizeDeps?.include;
if (include) {
  config.vite!.optimizeDeps!.include = include.map((dep) =>
    dep === 'mermaid' || dep.includes('>') ? dep : `mermaid > ${dep}`,
  );
}

export default config;
