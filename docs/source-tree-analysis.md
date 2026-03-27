# Análise da Árvore de Código-fonte — 4AITEAM-X

Mapa anotado da estrutura do projeto com propósito de cada diretório e arquivo crítico.

---

## Visão Geral

- **Tipo:** Monolito (Next.js 15 App Router)
- **Total de arquivos fonte:** ~140 (excluindo assets, node_modules, bmad framework)
- **LOC total:** ~20.000
- **Assets 3D:** ~2.100 arquivos (modelos Kenney OBJ/MTL)
- **Imagens:** ~37 arquivos (avatares, logos, screenshots)

---

## Árvore Anotada

```text
AITeam/
├── app/                           # Next.js App Router — páginas e API
│   ├── layout.tsx                 # ★ Root layout (VT323 pixel font, metadata)
│   ├── page.tsx                   # ★ Entry point: health check → redirect /setup ou render dashboard
│   ├── error.tsx                  # Error boundary global
│   ├── globals.css                # ★ Stylesheet monolítica (~5.900 LOC, CSS custom properties)
│   ├── icon.svg                   # Favicon SVG
│   ├── setup/
│   │   ├── page.tsx               # Rota /setup — setup wizard
│   │   └── SetupWizard.tsx        # Componente do wizard de configuração
│   ├── actions/
│   │   └── setup-save.ts          # Server Action para salvar configuração
│   └── api/                       # ★ 17 API Routes (BFF Pattern)
│       ├── agents/
│       │   ├── route.ts           # GET /api/agents — lista agentes mapeados
│       │   ├── command/
│       │   │   └── route.ts       # ★ POST /api/agents/command — hub de comunicação (CLI + ACP)
│       │   └── menus/
│       │       └── route.ts       # GET /api/agents/menus — menus das personas
│       ├── acp/
│       │   └── models/
│       │       └── route.ts       # GET /api/acp/models — modelos ACP disponíveis
│       ├── bridge/
│       │   └── route.ts           # GET /api/bridge — health check ACP
│       ├── config/
│       │   └── route.ts           # GET /api/config — configuração BMAD
│       ├── memory/
│       │   ├── route.ts           # GET/POST /api/memory — conversas e memory bank
│       │   ├── checkpoint/
│       │   │   └── route.ts       # GET/POST — checkpoints de sessão
│       │   ├── compact/
│       │   │   └── route.ts       # GET/POST — compactação do vault
│       │   ├── migrate/
│       │   │   └── route.ts       # POST — migração de .md legados
│       │   ├── search/
│       │   │   └── route.ts       # GET — busca MiniSearch no vault
│       │   └── vault/
│       │       └── route.ts       # CRUD — entradas do vault
│       ├── session/
│       │   ├── route.ts           # GET/POST — estado de workflow
│       │   └── stream/
│       │       └── route.ts       # GET — SSE para mudanças de sessão
│       ├── sprint/
│       │   └── route.ts           # GET/POST — sprint status (YAML)
│       ├── terminal/
│       │   └── execute/
│       │       └── route.ts       # POST — execução de shell (localhost only)
│       └── workflows/
│           └── route.ts           # GET — manifesto de workflows
│
├── components/                    # ★ ~44 componentes React (~6.200 LOC)
│   ├── MainContent.tsx            # ★ Orquestrador principal (~1.000 LOC)
│   ├── AgentsProvider.tsx         # Context provider do dashboard
│   ├── Layout.tsx                 # Shell: tema, filtros, modelo, barras
│   ├── Sidebar.tsx                # Navegação lateral por módulo
│   ├── TopBar.tsx                 # Cabeçalho com ações globais
│   ├── BottomBar.tsx              # Rodapé gamificado
│   ├── ModelBar.tsx               # Barra de seleção de modelo LLM/ACP
│   ├── FilterContext.tsx          # Contexto de filtros (status/módulo)
│   ├── ChatDrawer.tsx             # Painel lateral de chat
│   ├── CommandPopup.tsx           # Popup de comando rápido
│   ├── SpeechBubbleOverlay.tsx    # Bolhas flutuantes sobre agentes
│   ├── MessageRenderer.tsx        # Pipeline de renderização de mensagens
│   ├── MarkdownRenderer.tsx       # Markdown → HTML
│   ├── TerminalBlock.tsx          # Execução de código terminal inline
│   ├── MemoryVault.tsx            # Modal CRUD do vault de memória
│   ├── PixelAvatar.tsx            # Avatar pixel art por tema
│   ├── EasterEggs.tsx             # Konami code e easter eggs
│   ├── StarfieldCanvas.tsx        # Background canvas animado
│   ├── DayNightCycle.tsx          # Ciclo dia/noite CSS
│   ├── ThemeProvider.tsx          # Contexto de tema
│   ├── QuestLog.tsx               # Log de atividade gamificado
│   ├── rooms/                     # Salas 2D pixel art
│   │   ├── ConferenceRoom.tsx     # Sala de conferência
│   │   ├── JarvisOffice.tsx       # Escritório
│   │   └── Kitchen.tsx            # Cozinha
│   └── scene/                     # Cena 3D (Three.js / R3F)
│       ├── Scene3D.tsx            # Canvas principal R3F
│       ├── AgentCharacter.tsx     # Personagem 3D por agente
│       ├── OfficeEnvironment.tsx  # Ambiente 3D procedural
│       ├── ModelLoader.tsx        # Loader OBJ/MTL com cache
│       └── DayNightLight.tsx      # Iluminação dinâmica
│
├── lib/                           # ★ Lógica de negócio e utilitários
│   ├── aiteam-config.ts           # Config loader (3 prioridades)
│   ├── acp-client.ts              # JSON-RPC 2.0 client para Cursor ACP
│   ├── acp-manager.ts             # Singleton ACP (sessões, cache 30min TTL)
│   ├── health.ts                  # Health check (BMAD + Cursor CLI + config)
│   ├── model-config.ts            # Modelos LLM disponíveis
│   ├── useAgents.ts               # Hook useDashboard (polling 8s + SSE)
│   ├── types.ts                   # Tipos TypeScript compartilhados
│   ├── parseMultiAgentResponse.ts # Parser de respostas multi-agente
│   ├── sound.ts                   # Efeitos sonoros
│   ├── synergy.ts                 # Sinergia entre agentes
│   ├── theme.ts                   # Persistência de tema
│   ├── version.ts                 # Versão do app
│   ├── setup-discovery.ts         # Descoberta para setup wizard
│   ├── mock-agents.ts             # Dados mock para dev
│   ├── bmad/                      # ★ Parsers do BMAD framework
│   │   ├── discovery.ts           # discoverBmad() — varredura do manifesto
│   │   ├── agent-mapping.ts       # Combina BMAD agents → Agent[] para frontend
│   │   ├── parse-agents.ts        # Parser do agent-manifest.csv
│   │   ├── parse-config.ts        # Parser do config.yaml
│   │   ├── parse-persona.ts       # Parser de personas .mdc
│   │   ├── parse-session.ts       # R/W docs/session-state.json
│   │   ├── parse-sprint.ts        # Parser do sprint-status.yaml
│   │   ├── parse-workflows.ts     # Parser de workflows
│   │   ├── chat-sessions.ts       # Gerencia chatId por agente
│   │   └── memory-bank.ts         # Memory bank legado (deprecated)
│   └── memory/                    # ★ Sistema de memória v2
│       ├── types.ts               # Tipos: VaultEntry, Checkpoint, etc.
│       ├── vault.ts               # CRUD de entradas no vault
│       ├── search.ts              # Busca MiniSearch (BM25)
│       ├── inject.ts              # Injeção de contexto nas sessões
│       ├── session.ts             # Recuperação de sessão
│       ├── compact.ts             # Compactação periódica
│       ├── migrate.ts             # Migração de formato legado
│       └── __tests__/             # Testes unitários (Vitest)
│           ├── inject.test.ts
│           ├── migrate.test.ts
│           ├── search.test.ts
│           ├── session.test.ts
│           └── vault.test.ts
│
├── scripts/                       # Utilitários de build e setup
│   ├── cli.mjs                    # ★ CLI principal (npx 4aiteam-x)
│   ├── setup.mjs                  # Wizard interativo de configuração
│   ├── import-conversations.mjs   # Importador de conversas
│   ├── crop-avatars.mjs           # Processamento de imagens
│   └── generate-chibi-logo.mjs    # Gerador de logo chibi
│
├── public/                        # Assets estáticos
│   ├── images/
│   │   ├── agents/
│   │   │   ├── chibi/             # Avatares tema chibi (14 agentes)
│   │   │   └── hybrid/            # Avatares tema hybrid (14 agentes)
│   │   └── logos/                 # Logos do projeto
│   └── models/
│       └── kenney/                # ★ ~2.100 assets 3D (OBJ/MTL)
│           ├── building/          # Peças de construção
│           ├── characters/        # Personagens
│           └── furniture/         # Mobiliário
│
├── docs/                          # ★ Documentação gerada e manual
│   ├── architecture.md            # Arquitetura existente
│   ├── api-reference.md           # Referência de API existente
│   ├── developer-guide.md         # Guia do desenvolvedor
│   ├── user-guide.md              # Guia do usuário
│   ├── installation-guide.md      # Guia de instalação
│   ├── memory-system.md           # Sistema de memória
│   ├── memory-system-guide.md     # Guia do sistema de memória
│   ├── memory-system-comparison.md # Comparação de sistemas
│   ├── agent-catalog.md           # Catálogo de agentes
│   ├── sprint-status.yaml         # ★ Estado do sprint (file-system DB)
│   ├── session-state.json         # ★ Estado de sessão (runtime)
│   ├── chat-sessions.json         # ★ Mapa agentId → chatId (runtime)
│   ├── screenshots/               # Screenshots para README
│   └── superpowers/               # Specs e planos de features futuras
│       ├── specs/                 # Design specifications
│       └── plans/                 # Implementation plans
│
├── .memory/                       # ★ Memory bank (gitignored)
│   ├── _project.md                # Contexto compartilhado do projeto
│   ├── {agent-id}/               # Memória por agente (vault estruturado)
│   └── conversations/             # Histórico de conversas (gitignored)
│
├── package.json                   # ★ Dependências e scripts npm
├── tsconfig.json                  # Configuração TypeScript (strict)
├── next.config.ts                 # Configuração Next.js
├── vitest.config.ts               # Configuração Vitest
├── .eslintrc.json                 # ESLint (next/core-web-vitals)
├── .gitignore                     # Ignora .memory, .cursor, config, etc.
├── aiteam.config.json             # ★ Config 4AITEAM-X (gitignored, criado por setup)
├── aiteam.config.example.json     # Exemplo de configuração
├── CLAUDE.md                      # Instruções para Claude Code
├── CHANGELOG.md                   # Changelog do projeto
├── LICENSE                        # MIT
├── README.md                      # README principal (pt-br)
└── README.en.md                   # README em inglês
```

---

## Diretórios Críticos

| Diretório | Propósito | Arquivos-chave |
|-----------|-----------|----------------|
| `app/api/agents/command/` | Hub de comunicação com agentes | `route.ts` (~800 LOC) |
| `components/` | Todos os componentes React | `MainContent.tsx` (~1.000 LOC) |
| `lib/bmad/` | Parsers do framework BMAD | `discovery.ts`, `agent-mapping.ts` |
| `lib/memory/` | Sistema de memória persistente | `vault.ts`, `inject.ts`, `search.ts` |
| `app/globals.css` | Toda a estilização | ~5.900 LOC de CSS custom properties |
| `public/models/kenney/` | Assets 3D | ~2.100 arquivos OBJ/MTL |
| `docs/` | Documentação + estado runtime | YAML/JSON como "banco de dados" |
| `.memory/` | Dados de memória dos agentes | Gitignored, criado em runtime |

---

## Pontos de Entrada

| Tipo | Arquivo | Descrição |
|------|---------|-----------|
| Web App | `app/page.tsx` | Health check → setup ou dashboard |
| Setup | `app/setup/page.tsx` | Wizard de configuração inicial |
| CLI | `scripts/cli.mjs` | `npx 4aiteam-x` — atalho para dev server |
| API | `app/api/*/route.ts` | 17 rotas Next.js API Routes |

---

## Pontos de Integração

| De | Para | Mecanismo |
|----|------|-----------|
| Frontend (React) | Backend (API Routes) | `fetch()` + SSE (`EventSource`) |
| API Routes | Cursor Agent CLI | `child_process.spawn()` (stream-json) |
| API Routes | Cursor ACP | JSON-RPC 2.0 sobre stdio |
| API Routes | File System | `fs.readFileSync/writeFileSync` (JSON/YAML/MD) |
| Frontend | localStorage/sessionStorage | Persistência de preferências |
| Frontend | sendBeacon | Auto-save ao fechar aba |
