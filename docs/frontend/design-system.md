# Design system no web

A interface do Brokia segue o design system **Spectra**, em
`web/design-system/spectra-design-system/spectra-design-system/design-system.html` (fora do Git).
Esta página mostra como o catálogo virou código: tokens, componentes e as regras que valem
para qualquer tela nova.

## Tokens

O único lugar com valores de cor, fonte, raio, sombra e movimento é o `@theme` de
`web/app/globals.css`. A paleta padrão do Tailwind é desligada (`--color-*: initial`), então
classes como `bg-blue-500` nem existem. Os componentes usam só classes do tema, sem hex, `rgb()`
ou `style` com cor.

| Grupo       | Tokens                                                                                          | Origem no DS                                     |
| ----------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Cores       | `forest-50…950`, `emerald-50…950`, `white`, `black`                                             | 02 Colors (config do Play CDN)                   |
| Estados     | `danger-50/200/600/700`, `warning-50/200/600/800`                                               | Derivados; documentados na seção 14 do DS        |
| Fontes      | `font-display` (DM Sans via `next/font`, variável), `font-sans` (pilha do sistema), `font-mono` | 01 Typography                                    |
| Raios       | `rounded-card` 2.5rem, `rounded-panel` 2rem, `rounded-tile` 1.5rem                              | 04 Surfaces e 10 Cards                           |
| Sombras     | `shadow-cta` (botão primário), `shadow-card` (painéis brancos)                                  | 06 Actions e 04 Surfaces                         |
| Movimento   | `ease-spectra`, `ease-accordion`, `animate-rise/fade/pop/drawer-left/drawer-right/shimmer`      | 12 Motion (reveal 1 s, transições de 200–700 ms) |
| Utilitários | `.bg-grid-dark` (linhas de grade white/5 das faixas escuras), `.scrollbar-none`                 | 03 Backgrounds                                   |

### Contraste

- Sobre fundo claro: texto em `forest-950/800/700/600`; texto pequeno de destaque em `emerald-700`.
- Sobre `forest-950`: `white`, `white/70`, `forest-200`, `forest-300`, `emerald-400`.
- `forest-400/500` só em ícones, elementos decorativos ou texto a partir de 18 px.
- Erros e alertas: `danger-700` e `warning-800` sobre os fundos 50.

## Mapa DS → componentes

| Seção do DS                 | Peça do catálogo                                                     | Componente no web                                                                                                                                            |
| --------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 01 Typography               | Display DM Sans 300, `tracking-tight`, segunda parte em `forest-800` | Títulos de `PageHeader`, `AuthShell`, landing                                                                                                                |
| 03 Backgrounds              | Faixa escura com linhas de grade e brilho emerald                    | `Sidebar`, painel esquerdo do `AuthShell`, cartões escuros do dashboard                                                                                      |
| 04 Surfaces                 | Painel branco elevado, vidro escuro                                  | `Card` (`panel`, `raised`, `tile`), cartões de vidro do `AuthShell`                                                                                          |
| 05 Icons                    | Lucide e Solar via Iconify, traço 1.5                                | `Icon` (`components/ui/icon.tsx`, coleções offline)                                                                                                          |
| 06 Actions                  | Primário (gradiente), escuro, secundário (pílula), destaque          | `Button`, `ButtonLink` (`primary`, `dark`, `secondary`, `accent`)                                                                                            |
| 06 Actions                  | Link com seta, botões redondos                                       | `ArrowLink`, botões de ícone da barra superior                                                                                                               |
| 07 Navigation               | Navbar com links uppercase                                           | Cabeçalho da landing; `Topbar` (derivada)                                                                                                                    |
| 08 Badges and status        | Tag emerald, pílula "Most Popular"                                   | `Badge` (`emerald`, `solid`), `Eyebrow`                                                                                                                      |
| 09 Controls                 | Billing toggle                                                       | `Segmented` (claro e escuro)                                                                                                                                 |
| 09 Controls                 | Accordion de grade `0fr → 1fr`                                       | Seção "Contato e endereço" do cadastro                                                                                                                       |
| 10 Cards                    | Cartões de plano e de processo                                       | Cartões de plano do cadastro, cartões da landing e do dashboard                                                                                              |
| 11 Data display             | Números em mono                                                      | `font-mono` em contadores, paginação e datas                                                                                                                 |
| 12 Motion                   | Reveal, hover com elevação                                           | `animate-rise` nas páginas, `hover:-translate-y-1` nos atalhos                                                                                               |
| 13 Content groups           | Cabeçalho de seção sem número                                        | `Eyebrow` + `PageHeader`, `CardHeader`                                                                                                                       |
| 14 Componentes da aplicação | Estados, status, campos, tabela, callouts, shell                     | `Field`, `Input`, `Select`, `Textarea`, `Checkbox`, `StatusBadge`, `Callout`, `Pagination`, `Toast`, `Dialog`, `Drawer`, `Skeleton`, `EmptyState`, `Popover` |

A seção **Componentes da aplicação** foi acrescentada ao `design-system.html` nesta sprint.
Ela documenta, com os mesmos tokens, o que a área logada precisa e o catálogo original não tinha.

## Componentes

### `components/ui` (genéricos)

| Componente                                          | Uso                                                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `Button`, `ButtonLink`                              | Variantes `primary`, `dark`, `secondary`, `accent` (DS) e `ghost`, `danger`, `outline-dark` |
| `Field`                                             | Rótulo, dica, erro (com `aria-describedby` e `aria-invalid` no controle), "opcional"        |
| `Input`, `Select`, `Textarea`, `Checkbox`           | Controles de formulário (`h-12`, `rounded-xl`, foco `ring-emerald-500/10`)                  |
| `Card`, `CardHeader`                                | Superfícies brancas                                                                         |
| `Badge`, `Eyebrow`                                  | Selos e sobrelinhas                                                                         |
| `Dialog`, `Drawer`                                  | `<dialog>` nativo com `showModal()` (foco preso e Esc de graça); `Drawer bare` para o menu  |
| `Popover`, `MenuItem`                               | Menus suspensos da barra superior                                                           |
| `toast`, `Toaster`                                  | Pílulas de vidro escuro no canto inferior; `toast.success/error/info/warning`               |
| `Skeleton`, `EmptyState`, `Pagination`, `Segmented` | Estados de lista                                                                            |
| `Icon`                                              | Só nomes listados em `components/ui/icons.ts`                                               |

### Ícones

`pnpm icons` (rodado por `dev`, `build` e `typecheck`) lê `components/ui/icons.ts` e gera
`components/ui/icon-data.ts` (fora do Git) com só os ícones usados das coleções
`@iconify-json/lucide` e `@iconify-json/solar`. O traço do Lucide é ajustado para 1.5, como no
DS. Nenhuma chamada ao Iconify em runtime. Para um ícone novo: incluir o nome em `icons.ts`.

### `components/layout` e `components/domain`

| Componente         | Papel                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------ |
| `AuthShell`        | Moldura das páginas públicas de autenticação (faixa escura à esquerda a partir de 1024 px) |
| `AppShell`         | Barra lateral fixa recolhível (preferência em `localStorage`) ou gaveta abaixo de 1024 px  |
| `Sidebar`          | Itens de `nav-items.ts` filtrados por `permissions`; módulos futuros aparecem "Em breve"   |
| `Topbar`           | Seletor de corretora, busca rápida (Ctrl/⌘ K), sino e menu do usuário                      |
| `NotificationBell` | Contador, lista das 6 mais recentes e stream SSE                                           |
| `PageHeader`       | Cabeçalho padrão das telas internas                                                        |
| `StatusBadge`      | Mapa único status → cor da seção 12.2 do PRD                                               |

### Administração, auditoria e landing

| Componente                                   | Papel                                                                                                 |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `AdminShell` (`components/admin`)            | Moldura do superadmin: `Sidebar` com `groups` próprios, pílula "Plataforma" e "Voltar à corretora"    |
| `BrokerageStatusBadge`, `PlanBadge`          | Status da corretora (Ativa emerald, Suspensa danger) e plano                                          |
| `BrokerageFilterChip`                        | Chip do filtro `?brokerageId=` com nome e botão limpar                                                |
| `AuditLogsView`, `AuditLogDrawer`            | Tabela da auditoria (corretora e plataforma) e detalhe com antes/depois (`components/domain/audit`)   |
| `SectionLabel`, `GridLines` (`landing`)      | Sobrelinha das seções (ponto, traço e rótulo, sem número) e linhas verticais de grade do Overview     |
| `LandingHero`, `ProcessBand`, `FeaturesGrid` | Hero claro com vidro, faixa escura de processo e grade de recursos                                    |
| `ModulesMarquee`                             | Marquee dos módulos (`animate-marquee`), só na landing e parado com "reduzir movimento"               |
| `LandingPricing`, `LandingFaq`               | Planos de `GET /plans` (cache de 1 h, Free em destaque) e FAQ com `<details name="faq">` (sem script) |

A `Sidebar` aceita `groups`, `homeHref` e `navLabel` para servir às duas áreas; itens com `external`
abrem em outra aba com o ícone de link externo, e `exact` marca o item só na rota exata.

## Checklist para telas novas

1. Fundo da área logada `forest-50`; conteúdo em `Card` branco; faixas escuras só para destaque.
2. Títulos com `PageHeader` (DM Sans light, segunda parte em `forest-800`).
3. Nenhuma classe de cor fora do tema e nenhum hex; status sempre por `StatusBadge`.
4. Formulários com `Field` + controle; erros da API nos campos via `applyFieldErrors`.
5. Listas com `Skeleton` no carregamento, `EmptyState` sem dados e `Pagination`.
6. Testar em 375, 768, 1280 e 1920 px.

## Sem numeração

A interface não numera seções, cartões, etapas ou listas ("01", "02", "Passo 1"). Títulos e sobrelinhas
bastam; a ordem vem do layout. Os números das seções do `design-system.html` são só referência do
catálogo e não devem ser reproduzidos no app.
