# Documentação de Arquitetura — AITeam-X

**Projeto:** AITeam-X — Pixel-art Dashboard para Orquestração de Agentes BMAD
**Versão:** 0.12.0
**Tipo:** Monolito Web (BFF Pattern)
**Stack:** Next.js 15 + React 19 + TypeScript 5 + Three.js

---

## Sumário Executivo

AITeam-X é um dashboard visual em pixel art para orquestrar agentes de IA do framework BMAD via Cursor IDE. A aplicação é construída como um monolito Next.js 15 (App Router) com React 19 e TypeScript, apresentando uma cena 2D/3D interativa de um escritório virtual onde agentes de IA são visualizados e comandados.

A arquitetura segue o padrão **BFF (Backend For Frontend)**: o frontend é uma SPA client-side que se comunica com API routes Next.js no mesmo servidor, que por sua vez orquestram processos externos (Cursor Agent CLI e ACP) e gerenciam persistência via file system.

---

## Stack Tecnológico

| Categoria | Tecnologia | Versão | Justificativa |
|-----------|-----------|--------|---------------|
| Framework | Next.js (App Router) | 15.x | SSR/SSG, API routes, React Server Components |
| UI | React | 19.x | Concurrent features, hooks |
| Linguagem | TypeScript | 5.x | Strict mode, type safety |
| 3D Engine | Three.js | 0.183.x | Renderização 3D do escritório virtual |
| 3D React Bindings | @react-three/fiber | 9.5.x | React renderer para Three.js |
| 3D Helpers | @react-three/drei | 10.7.x | Abstrações comuns (controls, HTML, etc.) |
| 3D Pathfinding | three-pathfinding | 1.3.x | Navegação de personagens 3D |
| Full-text Search | MiniSearch | 7.2.x | Busca BM25 no vault de memória |
| YAML Parser | yaml | 2.8.x | Parsing de configs e manifesto BMAD |
| Testes | Vitest + V8 | 4.1.x | Testes unitários com cobertura |
| Linting | ESLint | 9.x | next/core-web-vitals |
| Estilização | CSS Custom Properties | N/A | ~5.900 LOC, fonte VT323, sem Tailwind |
| Runtime | Node.js | >=18 | Engine mínima |

---

## Padrão de Arquitetura

### Monolito em Camadas (BFF)

```text
┌─────────────────────────────────────────────────┐
│                   BROWSER                        │
│  ┌──────────────────────────────────────────┐   │
│  │         React SPA (Client-side)           │   │
│  │  AgentsProvider → MainContent → Components│   │
│  │  State: Context + localStorage + SSE      │   │
│  └───────────────┬──────────────────────────┘   │
│                  │ fetch() + EventSource         │
└──────────────────┼──────────────────────────────┘
                   │
┌──────────────────┼──────────────────────────────┐
│              NEXT.JS SERVER                      │
│  ┌───────────────┴──────────────────────────┐   │
│  │          API Routes (BFF Layer)           │   │
│  │  19 routes: agents, memory, session, etc. │   │
│  └──────┬───────────────┬───────────────────┘   │
│         │               │                        │
│  ┌──────┴──────┐ ┌──────┴──────┐                │
│  │  BMAD       │ │  Memory     │                │
│  │  Parsers    │ │  System     │                │
│  │  (lib/bmad) │ │  (lib/memory│                │
│  └──────┬──────┘ └──────┬──────┘                │
│         │               │                        │
│  ┌──────┴───────────────┴──────┐                │
│  │      File System (DB)       │                │
│  │  JSON / YAML / Markdown     │                │
│  └─────────────────────────────┘                │
│         │                                        │
│  ┌──────┴──────────────────────┐                │
│  │  External Processes          │                │
│  │  ├── Cursor Agent CLI        │                │
│  │  │   (child_process.spawn)   │                │
│  │  └── Cursor ACP              │                │
│  │      (JSON-RPC 2.0 / stdio)  │                │
│  └─────────────────────────────┘                │
└─────────────────────────────────────────────────┘
```

---

## Camada Frontend

### Gerenciamento de Estado

O estado é gerenciado através de **React Context** com polling e SSE:

- **`DashboardContext`** (via `AgentsProvider`): estado global — agentes, workflows, sprint, config, session
- **`FilterContext`**: filtros de status e módulo
- **`ModelContext`**: modelo LLM selecionado
- **`ThemeContext`**: tema visual (chibi/hybrid)

**Atualização de dados:**
- Polling a cada 8 segundos (`useDashboard` hook)
- SSE para mudanças de sessão (`/api/session/stream`)
- Auto-save de conversas a cada 30 segundos
- `sendBeacon` no `beforeunload` para garantir persistência

### Visualização

Dois modos de visualização:

1. **2D (Pixel Art)**: Salas CSS com agentes como sprites animados
   - `ConferenceRoom`, `JarvisOffice`, `Kitchen`
   - Pixel avatares por tema (chibi/hybrid)
   - Easter eggs interativos

2. **3D (Three.js)**: Escritório 3D com modelos Kenney
   - `Scene3D` → `Canvas` (R3F)
   - `OfficeEnvironment` — geometria procedural
   - `AgentCharacter` — personagens com billboards
   - `DayNightLight` — iluminação dinâmica

### Comunicação com Agentes

Dois caminhos de comunicação:

**Caminho A — Cursor CLI (padrão):**

```text
MainContent.sendToAgent()
    → POST /api/agents/command
    → spawn("cursor-agent", [...args])
    → stdout stream (JSON lines)
    → SSE events → UI
```

**Caminho B — Cursor ACP (modelo `acp:*` ou `cursor-bridge`):**

```text
MainContent.sendToAgent()
    → POST /api/agents/command
    → acpManager.getOrCreateSession()
    → JSON-RPC 2.0 (stdio)
    → session/update notifications
    → SSE events → UI
```

---

## Camada Backend (API Routes)

### Visão Geral das Rotas

| Grupo | Rotas | Propósito |
|-------|-------|-----------|
| Agents | 3 | Lista, comando, menus |
| Memory | 7 | Conversas, vault CRUD, busca, checkpoint, compactação, migração |
| Session | 2 + SSE | Workflow/party mode |
| Sprint | 1 | Progresso do sprint |
| Config | 1 | Configuração BMAD |
| ACP/Bridge | 2 | Modelos e health do ACP |
| Workflows | 1 | Manifesto de workflows |
| Terminal | 1 | Execução de shell (localhost) |
| Version | 1 | Verificação de atualizações npm |

### Verificação de Versão (`/api/version/check`)

O sistema verifica periodicamente se existe uma versão mais recente do AITeam-X no npm registry:

- **Servidor:** cache de 30 minutos, timeout de 5s para `registry.npmjs.org`, comparação semver
- **Cliente:** hook `useVersionCheck` verifica no boot, ao ganhar foco (`visibilitychange`), e a cada 30 minutos via `setInterval`
- **UI:** banner persistente no TopBar com link para release notes e botão de dismiss (salvo em `localStorage` por versão)

### Scripts de Build Robustos

Para resolver problemas recorrentes de corrupção do cache `.next`:

- **`scripts/clean-start.mjs`:** mata processos Next.js existentes na porta, limpa `.next`, inicia `next dev`
- **`scripts/safe-build.mjs`:** detecta e mata dev server ativo, limpa `.next`, executa `next build`

### Segurança

- Sem autenticação HTTP formal
- Rotas sensíveis (terminal, compact, migrate) restritas a **localhost only** via headers
- Validação de input em todas as rotas (regex, tamanho máximo, whitelist)

---

## Camada de Dados

### File System como Banco de Dados

| Arquivo | Formato | Propósito | Acesso |
|---------|---------|-----------|--------|
| `aiteam.config.json` | JSON | Config da aplicação | R/W (setup) |
| `bmad/_cfg/manifest.yaml` | YAML | Manifesto BMAD | R |
| `bmad/_cfg/agent-manifest.csv` | CSV | Registro de agentes | R |
| `bmad/{module}/config.yaml` | YAML | Config por módulo | R |
| `.cursor/rules/bmad/**/*.mdc` | MDC | Personas dos agentes | R |
| `docs/sprint-status.yaml` | YAML | Sprint progress | R/W |
| `docs/session-state.json` | JSON | Sessão ativa | R/W |
| `docs/chat-sessions.json` | JSON | Map agentId → chatId | R/W |
| `.memory/_project.md` | Markdown | Contexto do projeto | R/W |
| `.memory/{agent-id}/` | Markdown | Vault por agente | R/W |
| `.memory/conversations/*.json` | JSON | Histórico de conversas | R/W |

### Sistema de Memória

O sistema de memória usa uma arquitetura em camadas:

```text
┌─────────────────────────────────┐
│   Memory API (7 routes)         │
├─────────────────────────────────┤
│   inject.ts                     │  ← Injeção de contexto
│   search.ts (MiniSearch/BM25)   │  ← Busca semântica
│   vault.ts                      │  ← CRUD por categoria
│   compact.ts                    │  ← Compactação periódica
│   migrate.ts                    │  ← Migração legado → vault
│   session.ts                    │  ← Recovery de checkpoint
├─────────────────────────────────┤
│   .memory/ (File System)        │
│   ├── _project.md               │
│   ├── {agent-id}/               │
│   │   ├── decisions.md          │
│   │   ├── lessons.md            │
│   │   ├── tasks.md              │
│   │   ├── projects.md           │
│   │   └── handoffs.md           │
│   └── conversations/*.json      │
└─────────────────────────────────┘
```

Categorias do vault: `decisions`, `lessons`, `tasks`, `projects`, `handoffs`

---

## Camada de Configuração

Resolução de config com três prioridades:

1. **Variável de ambiente** `AITEAM_BMAD_ROOT` → sobrescreve `bmadRoot`
2. **`aiteam.config.json`** na raiz → configuração completa
3. **Defaults hardcoded** → fallback seguro

```typescript
interface AiteamConfig {
  bmadRoot: string;
  locations: Record<string, Location>;
  projectName: string;
  user: string;
  language: string;
  setupComplete: boolean;
}
```

---

## Health Check

`checkHealth()` executa em cada request à rota raiz:

1. Carrega config
2. Executa `discoverBmad()` para verificar manifesto
3. Verifica existência de `aiteam.config.json`
4. Se `setupComplete === false` → redirect para `/setup`

---

## Diagrama de Fluxo de Dados

```mermaid
graph TB
    subgraph Browser
        SPA[React SPA]
        LS[localStorage]
    end

    subgraph "Next.js Server"
        API[API Routes]
        BMAD[BMAD Parsers]
        MEM[Memory System]
    end

    subgraph "External"
        CLI[Cursor Agent CLI]
        ACP[Cursor ACP]
    end

    subgraph "File System"
        CONFIG[aiteam.config.json]
        MANIFEST[bmad/_cfg/manifest.yaml]
        SPRINT[docs/sprint-status.yaml]
        SESSION[docs/session-state.json]
        VAULT[.memory/]
    end

    SPA -->|fetch + SSE| API
    SPA -->|preferences| LS
    API -->|spawn| CLI
    API -->|JSON-RPC| ACP
    API --> BMAD
    API --> MEM
    BMAD -->|read| MANIFEST
    BMAD -->|read| CONFIG
    MEM -->|read/write| VAULT
    API -->|read/write| SPRINT
    API -->|read/write| SESSION
    CLI -->|stream-json| API
    ACP -->|notifications| API
```

---

## Decisões Arquiteturais

### 1. File System como DB

**Decisão:** Usar JSON/YAML/Markdown no file system em vez de banco de dados.
**Razão:** O app é uma ferramenta local de desenvolvimento, não um SaaS. O file system permite versionamento (git), edição manual e integração com ferramentas de desenvolvimento.
**Trade-off:** Sem queries complexas, sem transações ACID, possíveis race conditions em escrita concorrente.

### 2. CSS Monolítico sem Tailwind

**Decisão:** ~5.900 linhas de CSS com custom properties em `globals.css`.
**Razão:** Controle total sobre a estética pixel art. CSS custom properties permitem temas dinâmicos sem runtime JS.
**Trade-off:** Arquivo grande, potencial conflito de seletores, manutenção mais complexa.

### 3. Dual Communication (CLI + ACP)

**Decisão:** Suportar tanto Cursor Agent CLI (spawn) quanto Cursor ACP (JSON-RPC).
**Razão:** CLI é o caminho direto e estável; ACP oferece sessões persistentes e seleção de modelo.
**Trade-off:** Complexidade duplicada nos caminhos de comunicação.

### 4. Polling + SSE (não WebSocket)

**Decisão:** Polling a cada 8s para dados gerais + SSE para sessão.
**Razão:** Simplicidade de implementação com Next.js API Routes. SSE nativo sem biblioteca extra.
**Trade-off:** Latência de até 8s para atualizações não-SSE.

### 5. React Context (não Redux/Zustand)

**Decisão:** Estado global via React Context API.
**Razão:** Poucas "fatias" de estado global. Sem necessidade de middleware, devtools ou normalização.
**Trade-off:** Re-renders em cascata se o contexto não for bem segmentado.

---

## Módulos BMAD

Agentes pertencem a um de quatro módulos, cada um com localização padrão:

| Módulo | Propósito | Localização Padrão |
|--------|-----------|-------------------|
| `core` | BMAD Master (orquestrador) | Conference |
| `bmm` | Time de dev padrão (analyst, architect, dev, pm, sm, tea, tech-writer, ux-designer) | Office |
| `bmgd` | Game dev (game-architect, game-designer, game-dev, game-scrum-master) | Kitchen |
| `bmb` | Builder (bmad-builder) | Workspace |

Agentes são descobertos dinamicamente via `bmad/_cfg/agent-manifest.csv` — nenhum ID é hardcoded.
