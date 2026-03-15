# AITeam Team Overview

**Painel visual em estilo pixel art para orquestrar e monitorar agentes BMAD em tempo real.**

[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61dafb?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript)](https://www.typescriptlang.org/)
[![BMAD Method](https://img.shields.io/badge/BMAD-Method-ff6b6b)](https://github.com/bmad-method)
[![License](https://img.shields.io/badge/License-Proprietary-red)]()

---

## Visao Geral

O **AITeam Team Overview** e um dashboard interativo que transforma a gestao de agentes de IA em uma experiencia visual e intuitiva. Inspirado em jogos de simulacao tipo *sim manager*, o painel exibe agentes BMAD como personagens pixel art em um escritorio virtual, permitindo:

- **Visualizar** o status e a localizacao de cada agente em tempo real
- **Interagir** diretamente com agentes atraves de janelas de chat integradas
- **Orquestrar** workflows como Party Mode e brainstorming sessions
- **Monitorar** metricas de uso (mensagens, tokens in/out) por agente
- **Persistir** contexto e memorias entre sessoes de trabalho

O projeto utiliza o **BMAD Method** como framework de agentes, integrando-se nativamente com o **Cursor Agent CLI** para comunicacao bidirecional com LLMs.

---

## Screenshots

> *Interface pixel art com salas, workspaces e chat em tempo real com agentes BMAD.*

---

## Funcionalidades Principais

### Dashboard Pixel Art
- Salas compartilhadas: Conference Room, Jarvis Office, Kitchen
- Grid de workspaces individuais por agente
- Avatares pixel art animados com indicadores de status
- Barra lateral com lista filtrada de agentes (ALL / WORKING / por modulo)
- Barra inferior com avatares compactos e progresso do sprint

### Interacao com Agentes
- Selecao de agente (click) ou multi-selecao (Ctrl+click) para comandos em lote
- Janelas de conversa redimensionaveis com streaming em tempo real
- Bubble de "pensando" animado durante processamento
- Rendering de Markdown nas respostas
- Botao de stop para cancelar processamento
- Historico de conversa persistido entre reloads
- Sistema de z-index dinamico (bring-to-front)
- Selecao de texto nas janelas de dialogo

### Orquestracao BMAD
- Deteccao automatica de Party Mode e workflows ativos
- Agentes se movem dinamicamente para salas conforme o workflow
- Sessao de estado persistida em disco
- Metricas de mensagens e tokens por agente

### Sistema de Memoria Persistente
- Chat sessions persistidas em disco (sobrevivem restart do servidor)
- Memory Bank por agente com memorias estruturadas em Markdown
- Injecao automatica de contexto ao iniciar novas sessoes
- Auto-save de conversas a cada 30s + save on unload
- Memoria global do projeto compartilhada entre agentes

---

## Stack Tecnologico

| Camada | Tecnologia | Versao |
|--------|-----------|--------|
| Framework | Next.js (App Router) | 15.x |
| UI | React | 19.x |
| Linguagem | TypeScript | 5.x |
| Estilo | CSS custom (pixel art design system) | - |
| Fonte | VT323 (Google Fonts) | - |
| Backend | Next.js API Routes + SSE | - |
| Agentes | Cursor Agent CLI | latest |
| Parsing | yaml (npm) | 2.8.x |
| Framework de Agentes | BMAD Method | - |

---

## Inicio Rapido

### Pre-requisitos

- **Node.js** >= 18.0
- **npm** >= 9.0
- **Cursor Agent CLI** instalado (para interacao com agentes)
- **Windows 10/11** (testado; outros SOs podem funcionar)

### Instalacao

```bash
# Clonar o repositorio
git clone https://github.com/INOSX/AITeam.git
cd AITeam

# Instalar dependencias
npm install

# Iniciar o servidor de desenvolvimento
npm run dev
```

O painel estara disponivel em **http://localhost:3000**.

### Scripts Disponiveis

| Comando | Descricao |
|---------|-----------|
| `npm run dev` | Inicia o servidor de desenvolvimento (porta 3000) |
| `npm run build` | Gera o build de producao |
| `npm run start` | Inicia o servidor de producao |
| `npm run lint` | Executa o linter (ESLint) |

---

## Estrutura do Projeto

```
AITeam/
├── app/                          # Next.js App Router
│   ├── api/                      # API Routes (backend)
│   │   ├── agents/               # Agentes e comandos
│   │   │   ├── route.ts          # GET: lista agentes com status
│   │   │   └── command/route.ts  # POST: envia comando via SSE
│   │   ├── config/route.ts       # GET: configuracao BMAD
│   │   ├── memory/route.ts       # GET/POST: memoria e conversas
│   │   ├── session/              # Estado da sessao
│   │   │   ├── route.ts          # GET/POST: sessao ativa
│   │   │   └── stream/route.ts   # GET: SSE de mudancas
│   │   ├── sprint/route.ts       # GET/POST: status do sprint
│   │   └── workflows/route.ts    # GET: workflows disponiveis
│   ├── globals.css               # Design system pixel art (800+ linhas)
│   ├── layout.tsx                # Root layout (VT323, pt-BR)
│   └── page.tsx                  # Pagina principal
│
├── components/                   # Componentes React
│   ├── rooms/                    # Salas do escritorio virtual
│   │   ├── ConferenceRoom.tsx    # Sala de conferencia adaptativa
│   │   ├── JarvisOffice.tsx      # Escritorio do Jarvis
│   │   └── Kitchen.tsx           # Cozinha
│   ├── AgentsProvider.tsx        # Context Provider global
│   ├── CommandPopup.tsx          # Popup multi-agente
│   ├── Layout.tsx                # Shell (TopBar + Sidebar + BottomBar)
│   ├── MainContent.tsx           # Orquestrador principal (~500 linhas)
│   ├── MarkdownRenderer.tsx      # Renderer custom de Markdown
│   ├── PixelAvatar.tsx           # Avatar SVG pixel art
│   ├── SpeechBubbleOverlay.tsx   # Sistema de chat overlay
│   ├── ThinkingBubble.tsx        # Indicador de pensamento
│   ├── WorkspaceCell.tsx         # Celula de workspace
│   ├── WorkspaceGrid.tsx         # Grid de workspaces
│   └── ...                       # Sidebar, TopBar, BottomBar, etc.
│
├── lib/                          # Logica de negocio e utilitarios
│   ├── bmad/                     # Integracao BMAD
│   │   ├── agent-mapping.ts      # Mapeamento BmadAgent -> Agent
│   │   ├── chat-sessions.ts      # Persistencia de sessoes de chat
│   │   ├── memory-bank.ts        # Sistema de memoria persistente
│   │   ├── parse-agents.ts       # Parser do agent-manifest.csv
│   │   ├── parse-config.ts       # Parser do config.yaml
│   │   ├── parse-persona.ts      # Parser de persona (.mdc)
│   │   ├── parse-session.ts      # Estado de sessao + SSE
│   │   ├── parse-sprint.ts       # Parser do sprint-status.yaml
│   │   └── parse-workflows.ts    # Parser de workflows
│   ├── mock-agents.ts            # Dados mock (fallback)
│   ├── types.ts                  # Tipos TypeScript
│   └── useAgents.ts              # Hook de dashboard
│
├── bmad/                         # Configuracao BMAD (dados)
│   └── _cfg/
│       ├── agent-manifest.csv    # Manifesto de agentes
│       ├── config.yaml           # Configuracao global
│       └── agents/               # Definicoes individuais
│
├── .memory/                      # Memory Bank (persistente)
│   ├── _project.md               # Memorias globais do projeto
│   ├── {agent-id}.md             # Memorias por agente
│   └── conversations/            # Historico de conversas (JSON)
│
├── docs/                         # Documentacao do projeto
│   ├── architecture.md           # Arquitetura do sistema
│   ├── api-reference.md          # Referencia da API
│   ├── developer-guide.md        # Guia do desenvolvedor
│   ├── user-guide.md             # Guia do usuario
│   ├── memory-system.md          # Sistema de memoria
│   ├── product-brief-*.md        # Product brief original
│   ├── epics.md                  # Epicos e stories
│   └── sprint-status.yaml        # Status do sprint
│
├── .cursor/                      # Regras e skills do Cursor IDE
│   ├── rules/bmad/               # Regras BMAD (.mdc)
│   └── skills/                   # Skills OpenSpec
│
├── package.json
├── tsconfig.json
├── next.config.ts
└── .gitignore
```

---

## Documentacao

| Documento | Nivel | Descricao |
|-----------|-------|-----------|
| [Arquitetura](docs/architecture.md) | Tecnico/Arquitetural | Diagramas, fluxos de dados, decisoes de design |
| [Referencia da API](docs/api-reference.md) | Tecnico | Endpoints, parametros, exemplos de request/response |
| [Guia do Desenvolvedor](docs/developer-guide.md) | Desenvolvedor | Setup, convencoes, como contribuir |
| [Guia do Usuario](docs/user-guide.md) | Usuario Final | Como usar o painel, interagir com agentes |
| [Sistema de Memoria](docs/memory-system.md) | Tecnico/Conceitual | Arquitetura do memory bank, inspiracao clawVault |
| [Product Brief](docs/product-brief-AITeam-2026-03-12.md) | Produto | Visao, problema, solucao, escopo MVP |
| [Epicos e Stories](docs/epics.md) | Produto/Gestao | Backlog completo com 7 epicos e 14 stories |

---

## Agentes BMAD

O sistema integra nativamente os seguintes agentes do BMAD Method:

| Agente | Modulo | Papel |
|--------|--------|-------|
| BMad Master | core | Orquestrador principal, custodio de conhecimento |
| Analyst | bmm | Analista de negocios, pesquisa de dominio |
| Product Manager | bmm | Gestao de produto, PRD, epicos |
| Architect | bmm | Arquitetura de sistemas, tech spec |
| UX Designer | bmm | Design de experiencia do usuario |
| Scrum Master | bmm | Sprint planning, stories, code review |
| Developer | bmm | Implementacao de stories |
| Test Architect | bmm | Estrategia e design de testes |
| Tech Writer | bmm | Documentacao tecnica |
| BMad Builder | bmb | Criacao de modulos, agentes e workflows |
| Game Architect | bmgd | Arquitetura de jogos |
| Game Designer | bmgd | Design de jogos, GDD, narrativa |
| Game Developer | bmgd | Desenvolvimento de jogos |
| Game Scrum Master | bmgd | Gestao agil para game dev |

---

## Variaveis de Ambiente

Crie um arquivo `.env.local` na raiz (opcional):

```env
# Nenhuma variavel obrigatoria no momento.
# O sistema usa o Cursor Agent CLI instalado localmente.
# Variaveis futuras serao documentadas aqui.
```

---

## Contribuindo

1. Crie uma branch a partir de `develop`
2. Faca suas alteracoes seguindo as convencoes do projeto
3. Certifique-se de que `npm run lint` e `npm run build` passam
4. Abra um Pull Request para `develop`

Consulte o [Guia do Desenvolvedor](docs/developer-guide.md) para detalhes.

---

## Licenca

Projeto proprietario - **INOSX, Inc.** Todos os direitos reservados.

---

## Autor

**Mario Mayerle (MaMFLux)** - [INOSX](https://inosx.com)

---

*Construido com o BMAD Method - onde agentes de IA trabalham como um time.*
