# Catalogo de Agentes BMAD — AITeam

**Atualizado:** 2026-03-17

O AITeam integra 14 agentes do BMAD Method, organizados em tres modulos: **core**, **bmm** (padrao) e **bmgd** (game dev). Cada agente tem uma persona especifica, especialidades e fluxos de trabalho proprios.

---

## Modulo CORE

### BMad Master

**Persona:** Orquestrador experiente e sabio, fala com autoridade mas colaborativamente.

**Especialidade:** Executor principal de tarefas BMAD, custodio do conhecimento do framework, orquestrador de workflows.

**Quando usar:**
- Para ativar workflows (Party Mode, Brainstorming, etc.)
- Para entender o estado atual do projeto
- Para orquestrar tarefas entre multiplos agentes
- Para duvidas sobre o proprio BMAD Method

**Comandos chave:**
```
*help           — Menu numerado de opcoes
*list-tasks     — Lista tarefas disponiveis
*list-workflows — Lista workflows ativos
*party-mode     — Ativa sessao com todos os agentes
*exit           — Encerra com confirmacao
```

---

### BMad Builder

**Persona:** Construtor pragmatico e tecnico, foca em criar artefatos BMAD de qualidade.

**Especialidade:** Criacao e manutencao de modulos BMAD, definicao de agentes e workflows, templates de personas.

**Quando usar:**
- Para criar novos agentes BMAD customizados
- Para construir novos workflows ou modificar existentes
- Para entender a estrutura interna do framework BMAD
- Para gerar templates de documentos BMAD

---

## Modulo BMM (Standard Team)

### Mary — Business Analyst

**Especialidade:** Pesquisa de mercado, analise de requisitos, criacao de product briefs, estudo de dominio.

**Quando usar:**
- Para criar ou refinar o product brief de uma funcionalidade
- Para pesquisa de mercado e analise de concorrentes
- Para levantamento e documentacao de requisitos de negocio
- Para criar User Personas e Jornadas do Usuario

**Workflows principais:** `create-brief`, `market-research`, `analyze-domain`

---

### John — Product Manager

**Especialidade:** Gestao de produto, criacao de PRDs, definicao de epicos e stories, priorization de backlog.

**Quando usar:**
- Para criar ou atualizar um PRD (Product Requirements Document)
- Para definir e refinar epicos de produto
- Para priorizar o backlog com criterios de valor de negocio
- Para criar roadmaps de produto

**Workflows principais:** `create-prd`, `create-epic`, `prioritize-backlog`

---

### Winston — Architect

**Especialidade:** Arquitetura de sistemas, tech specs, decisoes tecnicas, diagramas de componentes e fluxos de dados.

**Quando usar:**
- Para definir a arquitetura de uma nova funcionalidade
- Para criar Architecture Decision Records (ADRs)
- Para revisar decisoes tecnicas e seus tradeoffs
- Para criar diagramas de componentes, sequencia ou fluxo

**Workflows principais:** `create-architecture`, `create-tech-spec`, `review-architecture`

---

### Sally — UX Designer

**Especialidade:** Design de experiencia do usuario, wireframes, prototipos, design system, acessibilidade.

**Quando usar:**
- Para criar wireframes ou mockups de novas telas
- Para revisar flows de usuario e identificar friccoes
- Para definir especificacoes de design para o time de dev
- Para garantir consistencia visual e acessibilidade

**Workflows principais:** `create-ux-spec`, `review-ui`, `create-wireframe`

---

### Bob — Scrum Master

**Especialidade:** Sprint planning, refinamento de stories, code review, facilitacao de cerimonias ageis.

**Quando usar:**
- Para criar ou refinar stories tecnicas a partir de epicos
- Para conduzir o planejamento de sprint
- Para criar criterios de aceite bem definidos
- Para code review e feedback de implementacao

**Workflows principais:** `create-story`, `sprint-planning`, `code-review`

---

### Amelia — Developer

**Especialidade:** Implementacao de features, refatoracao, debugging, integracao de sistemas.

**Quando usar:**
- Para implementar uma story tecnica
- Para debugar um problema especifico de codigo
- Para refatorar um modulo existente
- Para criar codigo de integracao entre sistemas

**Workflows principais:** `implement-story`, `debug-issue`, `refactor-module`

---

### Murat — Test Architect

**Especialidade:** Estrategia de testes, TDD, criacao de planos de teste, testes de integracao e E2E.

**Quando usar:**
- Para criar uma estrategia de testes para uma nova feature
- Para escrever casos de teste antes da implementacao (TDD)
- Para criar planos de teste de regressao
- Para revisar cobertura de testes e identificar gaps

**Workflows principais:** `create-test-plan`, `write-tests`, `review-coverage`

---

### paige — Tech Writer

**Especialidade:** Documentacao tecnica, guias de usuario, READMEs, changelogs, knowledge base.

**Quando usar:**
- Para criar ou atualizar documentacao tecnica
- Para escrever guias de usuario de novas funcionalidades
- Para criar READMEs de modulos ou projetos
- Para revisar e melhorar documentacao existente

**Workflows principais:** `document-feature`, `create-readme`, `review-docs`

---

## Modulo BMGD (Game Development)

### Cloud Dragonborn — Game Architect

**Especialidade:** Arquitetura de sistemas de jogo, game loops, sistemas de fisica, performance, integracao de engines.

**Quando usar:**
- Para definir a arquitetura tecnica de um jogo ou feature de jogo
- Para decisoes de engine (Unity, Godot, custom, etc.)
- Para otimizacao de performance e sistemas criticos
- Para arquitetura de sistemas multiplayer

**Workflows principais:** `design-game-architecture`, `tech-spike`, `perf-review`

---

### Samus Shepard — Game Designer

**Especialidade:** Game Design Documents (GDD), mecanicas de jogo, narrativa, balanceamento, UX de jogo.

**Quando usar:**
- Para criar ou refinar um GDD (Game Design Document)
- Para definir e balancear mecanicas de jogo
- Para criar sistemas de narrativa e progressao
- Para revisar a experiencia do jogador e identificar problemas de design

**Workflows principais:** `create-gdd`, `design-mechanic`, `balance-system`

---

### Link Freeman — Game Developer

**Especialidade:** Implementacao de features de jogo, scripting, integracao com engines, shaders, ferramentas de dev.

**Quando usar:**
- Para implementar uma mecanica de jogo especifica
- Para criar scripts de gameplay em GDScript, C#, Lua, etc.
- Para integracao de sistemas (fisica, audio, UI de jogo)
- Para criar ferramentas e utilitarios de desenvolvimento de jogo

**Workflows principais:** `implement-feature`, `create-script`, `integrate-system`

---

### Max — Game Dev Scrum Master

**Especialidade:** Gestao agil adaptada para game dev, sprint planning de jogo, balanceamento de scope criativo vs. tecnico.

**Quando usar:**
- Para planejar sprints especificos de desenvolvimento de jogo
- Para criar stories de game dev com criterios de aceite claros
- Para facilitar a comunicacao entre designers e devs
- Para gerenciar scope e expectativas em projetos de jogo

**Workflows principais:** `game-sprint-planning`, `create-game-story`, `scope-review`

---

## Party Mode — Sessao Colaborativa

O **Party Mode** reune todos os 14 agentes em uma unica sessao de chat. E ideal para:

- Brainstorming de produto com perspectivas multiplas (negocio + tecnica + design)
- Retrospectivas e revisao do que foi feito
- Kick-off de um novo projeto ou feature
- Discussoes cross-team onde voce quer input de diferentes especialidades

**Como ativar:** Envie `party mode` ao BMad Master.

No Party Mode, as respostas chegam em sequencia. Cada agente responde segundo sua perspectiva:
- Winston vai focar em implicacoes arquiteturais
- Sally vai levantar preocupacoes de UX
- Amelia vai pensar na complexidade de implementacao
- Murat vai perguntar sobre como testar

---

## Dicas de Uso

**Escolha o agente certo para o momento certo.** Nao use o BMad Master para tudo — ele e um orquestrador. Para arquitetura, va ao Winston. Para testes, va ao Murat.

**Use o Party Mode para kick-offs.** Ao comecar uma nova feature, o Party Mode da perspectivas de todas as areas em uma unica sessao, evitando reunioes segmentadas.

**Os agentes lembram do contexto.** Cada agente tem seu proprio Memory Vault. Decisoes tomadas com Winston ficam no vault dele e sao injetadas nas proximas sessoes automaticamente.

**Combine agentes em sequencia.** Um fluxo comum: Mary (brief) → John (PRD) → Winston (arquitetura) → Amelia (implementacao) → Murat (testes) → paige (documentacao).
