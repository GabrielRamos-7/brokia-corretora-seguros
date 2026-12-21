---
layout: home

hero:
  name: Brokia
  text: Documentação técnica
  tagline: SaaS multi-tenant para corretoras de seguros
  actions:
    - theme: brand
      text: Visão de serviços
      link: /architecture/overview
    - theme: alt
      text: Registro das sprints
      link: /sprints/01

features:
  - title: Arquitetura
    details: Serviços, redes e camadas da API, multi-tenant por corretora (brokerageId).
  - title: Domínio
    details: Glossário, máquinas de estado e regras de comissão.
  - title: Operação
    details: Ambiente local, deploy no Docker Swarm, backup e solução de problemas.
---

## Como rodar esta documentação

```bash
pnpm docs:dev    # servidor local com recarga
pnpm docs:build  # gera docs/.vitepress/dist
```

A documentação é servida apenas localmente e não faz parte do stack de produção. A referência
completa da API REST (OpenAPI com Scalar) fica em `/api/docs`, servida pela própria API.
