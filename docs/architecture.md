# Arquitetura do Sistema - AITeam Team Overview

**Versao:** 1.0  
**Data:** 2026-03-15  
**Autor:** Tech Writer Agent (BMAD Method)  
**Status:** Atual

---

## 1. Visao Arquitetural

O AITeam Team Overview segue uma arquitetura **monolitica modular** baseada em Next.js, onde frontend e backend coexistem no mesmo processo. O sistema e composto por tres camadas principais:

```
┌─────────────────────────────────────────────────────────┐
│                    BROWSER (Client)                      │
│                                                          │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────┐ │
│  │ AgentsProvider│  │ MainContent  │  │ SpeechBubble  │ │
│  │  (Context)   │  │ (Orchestrator)│  │  Overlay      │ │
│  └──────┬───────┘  └──────┬───────┘  └───────┬───────┘ │
│         │                  │                   │         │
│         ▼                  ▼                   ▼         │
│  ┌─────────────────────────────────────────────────────┐│
│  │              Polling (8s) + SSE + Fetch              ││
│  └─────────────────────────┬───────────────────────────┘│
└────────────────────────────┼────────────────────────────┘
                             │ HTTP
┌────────────────────────────┼────────────────────────────┐
│                    NEXT.JS SERVER                        │
│                                                          │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────┐ │
│  │  API Routes   │  │  BMAD Parser │  │ Memory Bank   │ │
│  │  (REST + SSE) │  │  (lib/bmad/) │  │ (.memory/)    │ │
│  └──────┬───────┘  └──────┬───────┘  └───────┬───────┘ │
│         │                  │                   │         │
│         ▼                  ▼                   ▼         │
│  ┌─────────────────────────────────────────────────────┐│
│  │              File System (BMAD config, docs)         ││
│  └─────────────────────────┬───────────────────────────┘│
└────────────────────────────┼────────────────────────────┘
                             │ child_process.spawn
┌────────────────────────────┼────────────────────────────┐
│                  CURSOR AGENT CLI                        │
│                                                          │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────┐ │
│  │  create-chat  │  │   --resume   │  │ stream-json   │ │
│  │  (sessions)   │  │  (context)   │  │ (real-time)   │ │
│  └──────────────┘  └──────────────┘  └───────────────┘ │
└─────────────────────────────────────────────────────────┘
```

---

## 2. Componentes do Sistema

### 2.1 Frontend (React)

O frontend e uma Single Page Application renderizada pelo Next.js App Router.

#### Hierarquia de Componentes

```
<html> (layout.tsx - VT323 font, pt-BR)
└── <Home> (page.tsx)
    └── <AgentsProvider> (Context global)
        └── <Layout> (Shell visual)
            ├── <TopBar> (Titulo + Relogio)
            ├── <Sidebar> (Lista + Filtros)
            │   └── <AgentListItem> (x N agentes)
            ├── <MainContent> (Orquestrador principal)
            │   ├── <ConferenceRoom>
            │   ├── <JarvisOffice>
            │   ├── <Kitchen>
            │   ├── <WorkspaceGrid>
            │   │   └── <WorkspaceCell> (x N agentes)
            │   ├── <CommandPopup> (multi-agente)
            │   └── <SpeechBubbleOverlay> (chat windows)
            │       ├── ChatThread
            │       ├── ReplyInput
            │       ├── ElapsedTimer
            │       └── ResizeHandles
            └── <BottomBar> (Avatares + Sprint)
```

#### Gestao de Estado

| Estado | Escopo | Persistencia |
|--------|--------|-------------|
| `agents[]` | AgentsProvider (Context) | Polling 8s via API |
| `session` | AgentsProvider (Context) | SSE + disco |
| `conversations` | MainContent (local) | Auto-save 30s + beforeunload |
| `agentResponses` | MainContent (local) | Em memoria (sessao) |
| `agentStats` | MainContent (local) | Em memoria (sessao) |
| `thinkingIds/streamingIds` | MainContent (local) | Transiente |

### 2.2 Backend (API Routes)

O backend e composto por API Routes do Next.js que atuam como BFF (Backend For Frontend).

| Rota | Metodo | Funcao | Protocolo |
|------|--------|--------|-----------|
| `/api/agents` | GET | Lista agentes com status | JSON |
| `/api/agents/command` | POST | Envia comando ao agente | SSE |
| `/api/config` | GET | Configuracao BMAD | JSON |
| `/api/memory` | GET/POST | Memory bank e conversas | JSON |
| `/api/session` | GET/POST | Estado da sessao | JSON |
| `/api/session/stream` | GET | Mudancas de sessao | SSE |
| `/api/sprint` | GET/POST | Status do sprint | JSON |
| `/api/workflows` | GET | Workflows disponiveis | JSON |

### 2.3 Camada de Dados (lib/bmad/)

Parsers que leem dados do file system BMAD:

```
bmad/_cfg/
├── agent-manifest.csv    ──→  parse-agents.ts    ──→  BmadAgent[]
├── config.yaml           ──→  parse-config.ts    ──→  BmadConfig
└── agents/*.mdc          ──→  parse-persona.ts   ──→  Persona + MDC content

docs/
├── session-state.json    ──→  parse-session.ts   ──→  SessionState
└── sprint-status.yaml    ──→  parse-sprint.ts    ──→  SprintStatus

.cursor/rules/bmad/       ──→  parse-workflows.ts ──→  BmadWorkflow[]
```

O `agent-mapping.ts` combina todas essas fontes para produzir o array final `Agent[]` que o frontend consome.

### 2.4 Sistema de Comunicacao com Agentes

O fluxo de comando para um agente segue este pipeline:

```
User Input
    │
    ▼
MainContent.sendToAgent()
    │
    ├── Update UI state (thinking, stats)
    ├── Append to conversation history
    │
    ▼
fetch("/api/agents/command", { SSE })
    │
    ▼
route.ts POST handler
    │
    ├── getChatId(agentId)     ←── chat-sessions.json (disco)
    │   ├── (exists) → resume session
    │   └── (null) → createChatSession()
    │       ├── Load .mdc persona content
    │       ├── Load memory bank
    │       └── Compose initial prompt
    │
    ├── Detect side effects (party-mode, exit)
    │
    ▼
spawn(cursor-agent CLI)
    │
    ├── --resume <chatId>
    ├── --output-format stream-json
    ├── --stream-partial-output
    ├── --trust
    └── --workspace <cwd>
    │
    ▼
ReadableStream (SSE)
    │
    ├── type: "thinking"  → ThinkingBubble animation
    ├── type: "status"    → Model info
    ├── type: "chunk"     → Streaming text
    ├── type: "done"      → Final response + tokens
    └── type: "error"     → Error display
    │
    ▼
SpeechBubbleOverlay renders response
```

### 2.5 Sistema de Memoria

```
.memory/
├── _project.md              # Conhecimento global do projeto
│                            # (stack, decisoes, preferencias)
│
├── {agent-id}.md            # Memorias por agente
│   ├── ## Decisoes Tecnicas
│   ├── ## Contexto de Projeto
│   ├── ## Preferencias do Utilizador
│   └── ## Notas de Sessao
│
└── conversations/           # Historico de conversas (JSON)
    └── {agent}_{timestamp}.json

docs/
└── chat-sessions.json       # Mapa agentId → chatId (Cursor CLI)
```

**Fluxo de Persistencia:**

1. **Chat Sessions**: `setChatId()` salva em `docs/chat-sessions.json` a cada nova sessao
2. **Conversas**: Auto-save a cada 30s + `sendBeacon` ao fechar a pagina
3. **Memory Bank**: Injetado no prompt inicial ao criar nova sessao do CLI
4. **Restauracao**: Ao carregar a pagina, `/api/memory?action=conversations` restaura o historico

---

## 3. Decisoes de Arquitetura

### ADR-001: SSE ao inves de WebSocket

**Contexto:** Necessidade de streaming em tempo real das respostas dos agentes.

**Decisao:** Usar Server-Sent Events (SSE) via `ReadableStream` nas API Routes.

**Razoes:**
- SSE e nativo do HTTP, sem necessidade de upgrade de conexao
- Next.js API Routes suportam nativamente `ReadableStream`
- Unidirecional (servidor → cliente) e suficiente para streaming
- Mais simples de implementar e debugar que WebSocket

### ADR-002: Cursor Agent CLI ao inves de API direta

**Contexto:** Necessidade de interacao com LLMs para os agentes responderem.

**Decisao:** Usar o Cursor Agent CLI (`cursor-agent`) via `child_process.spawn`.

**Razoes:**
- Gestao nativa de sessoes (`create-chat`, `--resume`)
- Streaming de output em JSON (`--output-format stream-json`)
- Sem necessidade de chaves de API separadas
- Integra com o ecossistema Cursor existente

### ADR-003: File System como banco de dados

**Contexto:** Necessidade de persistir estado entre restarts.

**Decisao:** Usar arquivos JSON e Markdown no file system local.

**Razoes:**
- Zero dependencias externas (sem Redis, sem DB)
- Editavel manualmente e versionavel com Git
- Compativel com a filosofia BMAD de transparencia
- Suficiente para escala de uso interno (single user)

### ADR-004: Polling + SSE hibrido

**Contexto:** Diferentes dados tem diferentes necessidades de atualizacao.

**Decisao:** Polling de 8s para dados gerais + SSE para eventos de sessao e streaming.

**Razoes:**
- Dados de agentes/sprint mudam lentamente → polling e adequado
- Respostas de chat precisam de real-time → SSE e necessario
- Mudancas de sessao (party mode) notificam imediatamente via SSE

### ADR-005: Design System CSS puro (sem Tailwind)

**Contexto:** Estetica pixel art requer controle granular de estilos.

**Decisao:** CSS global customizado com variaveis CSS, sem framework de utilidade.

**Razoes:**
- Pixel art exige propriedades especificas (`image-rendering: pixelated`, bordas solidas)
- Componentes altamente tematizados nao se beneficiam de classes utilitarias
- Um unico `globals.css` mantem a coerencia visual
- Fonte VT323 aplicada globalmente via `next/font`

---

## 4. Modelos de Dados

### Agent (Frontend)

```typescript
interface Agent {
  id: string;            // "bmad-master", "architect", etc.
  name: string;          // "BMAD MASTER" (display uppercase)
  displayName: string;   // "BMad Master" (from manifest)
  status: AgentStatus;   // "working" | "idle" | "offline" | "in-meeting"
  progress?: number;     // 0-100 (sprint progress)
  location: Location;    // "conference" | "office" | "kitchen" | "workspace"
  workspaceId?: string;  // Agent ID if in workspace
  avatar: string;        // Emoji/icon
  module: BmadModule;    // "core" | "bmb" | "bmgd" | "bmm"
  role: string;          // BMAD role description
  title: string;         // Agent title
  assignedWorkflows: string[];  // Workflow names
  currentStory?: string; // Active sprint story
}
```

### SessionState (Shared)

```typescript
interface SessionState {
  activeWorkflow: string | null;  // "party-mode", null
  workflowLabel: string;          // "Party Mode"
  participants: string[];         // ["bmad-master", "architect", ...]
  location: Location;             // Where participants gather
  startedAt: string;              // ISO timestamp
  startedBy: string;              // Agent who started it
}
```

### ConversationMessage (Frontend)

```typescript
interface ConversationMessage {
  role: "user" | "agent";
  text: string;
}
```

---

## 5. Fluxos de Dados

### 5.1 Carregamento Inicial

```
Browser loads page.tsx
    │
    ▼
AgentsProvider monta
    │
    ├── fetch /api/agents      → Agent[] (com status, location)
    ├── fetch /api/sprint      → SprintStatus
    ├── fetch /api/workflows   → BmadWorkflow[]
    ├── fetch /api/config      → BmadConfig
    └── SSE /api/session/stream → SessionState updates
    │
    ▼
MainContent monta
    │
    ├── fetch /api/memory?action=conversations → Restaura historico
    └── POST /api/memory (init-project) → Garante _project.md
    │
    ▼
UI renderiza com dados completos
    │
    ▼
setInterval(8000) → Polling de agentes/sprint/config
```

### 5.2 Interacao com Agente

```
User clica em agente
    │
    ├── (Single click) → openEmptyBubble() ou reopenBubble()
    └── (Ctrl+click) → Adiciona a selecao multi-agente
    │
    ▼
User digita mensagem no ReplyInput
    │
    ▼
sendToAgent(agentId, command)
    │
    ├── AbortController criado
    ├── Conversa atualizada (user msg)
    ├── Stats incrementados (tokensIn)
    ├── ThinkingBubble ativado
    │
    ▼
streamCommandToAgent() → SSE
    │
    ├── onThinking → Exibe texto de pensamento
    ├── onChunk → Streaming de texto + stats update
    ├── onDone → Finaliza + tokens finais
    └── onError → Exibe erro
    │
    ▼
Auto-save conversa (30s interval)
```

---

## 6. Seguranca

### Modelo de Ameaca

| Risco | Mitigacao | Status |
|-------|-----------|--------|
| Execucao arbitraria via CLI | Flag `--trust` requer revisao | Aceito (tool interno) |
| Dados sensiveis em .memory/ | .gitignore para conversations/ | Implementado |
| SSRF via API Routes | Sem fetch externo nas routes | N/A |
| XSS em respostas de agentes | MarkdownRenderer custom sem `dangerouslySetInnerHTML` | Implementado |

### Nota de Seguranca

Este sistema e projetado para uso interno por desenvolvedores. Nao possui autenticacao, autorizacao ou rate limiting. Nao deve ser exposto a redes publicas sem camadas adicionais de seguranca.

---

## 7. Performance

| Metrica | Valor Observado | Alvo |
|---------|----------------|------|
| Tempo de carregamento inicial | ~3-4s (compilacao dev) | < 5s |
| Polling interval | 8s | 5-10s |
| Streaming latency (primeiro chunk) | ~2-5s (depende do LLM) | < 10s |
| Memory footprint (browser) | ~30-50MB | < 100MB |
| Processos CLI simultaneos | Sem limite hard | Recomendado < 5 |

---

## 8. Evolucao Futura

| Fase | Objetivo | Impacto Arquitetural |
|------|----------|---------------------|
| v1.1 | Busca semantica no memory bank | Adicionar qmd/embeddings |
| v1.2 | Historico e analytics de sessoes | Adicionar storage persistente |
| v2.0 | Multi-usuario | Autenticacao + banco de dados |
| v2.1 | Deploy em cloud | Containerizacao + secrets management |
| v2.2 | Plugins de integracao | API de extensao |
