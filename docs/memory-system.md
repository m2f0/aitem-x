# Sistema de Memoria Persistente - AITeam Team Overview

**Versao:** 2.1
**Atualizado:** 2026-03-17
**Status:** Implementado e em producao

---

## 1. Visao Geral

O sistema resolve o problema de "morte de contexto" (*context death*): a cada nova sessao, agentes de IA perdem todo conhecimento acumulado. A solucao e uma arquitetura de cinco camadas complementares que persiste, estrutura, extrai, busca e injeta memoria automaticamente.

```
┌──────────────────────────────────────────────────┐
│         Camada 5: Extracao via LLM               │
│  extract.ts spawna Cursor CLI em sessao nova     │
│  e extrai decisoes/licoes/handoffs/tasks         │
├──────────────────────────────────────────────────┤
│         Camada 4: Injecao de Contexto             │
│  buildContext() compoe memoria relevante          │
│  e a injeta no prompt de novas sessoes            │
├──────────────────────────────────────────────────┤
│         Camada 3: Busca BM25                      │
│  MiniSearch indexa o vault e recupera             │
│  decisions/lessons relevantes ao comando          │
├──────────────────────────────────────────────────┤
│         Camada 2: Memory Vault                    │
│  Storage estruturado por agente e categoria       │
│  Markdown com frontmatter de ID e tags            │
├──────────────────────────────────────────────────┤
│         Camada 1: Persistencia de Sessoes         │
│  Chat sessions + historico de conversas           │
│  Checkpoints para recovery                        │
└──────────────────────────────────────────────────┘
```

---

## 2. Camada 1: Persistencia de Sessoes

### Chat Sessions (`docs/chat-sessions.json`)

Mapeia `agentId` → `chatId` do Cursor CLI para permitir retomar sessoes com `--resume`.

```json
{ "bmad-master": "chat_abc123", "dev": "chat_def456" }
```

### Historico de Conversas (`.memory/conversations/`)

Auto-salvo a cada 30s via `setInterval` e no `beforeunload` via `sendBeacon`.

```
.memory/conversations/
├── bmad-master_2026-03-15T23-04-23-463Z.json
└── dev_2026-03-16T10-15-00-000Z.json
```

Formato de cada arquivo:
```json
{
  "agentId": "bmad-master",
  "savedAt": "2026-03-15T23:04:23.463Z",
  "messages": [
    { "role": "user", "text": "..." },
    { "role": "agent", "text": "..." }
  ]
}
```

### Checkpoints (`.memory/.vault/checkpoints/{agentId}.json`)

Salvos automaticamente pelo `POST /api/memory/sleep`. Usados para recovery quando o servidor reinicia no meio de uma sessao ativa. Validos por 2 horas (`TWO_HOURS_MS = 7_200_000`).

```json
{
  "agentId": "bmad-master",
  "savedAt": 1773679871839,
  "messages": [...],
  "chatId": "chat_abc123"
}
```

---

## 3. Camada 2: Memory Vault

### Estrutura de Arquivos

```
.memory/
├── _project.md                    # Contexto global do projeto (injetado em todos os agentes)
├── project.md                     # Alias do _project.md
├── {agentId}/                     # Diretorio por agente
│   ├── decisions.md               # Decisoes tecnicas e arquiteturais
│   ├── lessons.md                 # Licoes aprendidas e bugs corrigidos
│   ├── handoffs.md                # Resumos de sessao (mais recente primeiro)
│   ├── tasks.md                   # Tarefas abertas (checkboxes [ ] / [x])
│   └── projects.md                # Contexto de projeto por agente
├── conversations/                 # Historico raw (gitignored)
└── .vault/
    ├── index.json                 # Indice BM25 persistido do MiniSearch
    ├── checkpoints/{agentId}.json # Checkpoints de sessao
    └── pending/{agentId}.json     # Fila de extracao LLM (um arquivo por agente)
```

### Categorias (`VaultCategory`)

| Categoria | Uso |
|-----------|-----|
| `decisions` | Decisoes tecnicas tomadas ("decidimos usar SSE", "vamos adotar...") |
| `lessons` | Licoes aprendidas, bugs corrigidos, insights ("aprendi", "o problema era...") |
| `handoffs` | Resumo de cada sessao — gerado pelo LLM via `extract.ts` (v2.1) ou manualmente |
| `tasks` | Tarefas abertas no formato `- [ ] descricao` |
| `projects` | Contexto do projeto (stack, arquitetura, objetivos) |

### Formato de Entrada no Markdown

```markdown
<!-- id:1773679871839 -->
## 2026-03-16T16:51 · #react #typescript #components

Conteudo da memoria em markdown livre.

---
```

- `id` e `Date.now()` garantindo unicidade
- Tags extraidas automaticamente via `/#(\w+)/g` do conteudo
- Entradas ordenadas por `id` decrescente (mais recente primeiro)
- Tag `#llm-extracted` indica entradas criadas pela Camada 5 (extracao via LLM)

### API do Vault (`lib/memory/vault.ts`)

```typescript
readCategory(agentId, category)              // le todas as entradas de uma categoria
appendEntry(agentId, category, content, tags) // cria nova entrada (enfileirada, thread-safe)
updateEntry(agentId, category, id, content)   // atualiza entrada existente
deleteEntry(agentId, category, id)            // remove entrada
listAgents()                                  // lista todos os agentes com vault
getCategoryCounts(agentId)                    // contagem por categoria
```

Escritas sao serializadas via `writeQueue` (Promise chain) para evitar race conditions.

---

## 4. Camada 3: Busca BM25 (`lib/memory/search.ts`)

O indice MiniSearch e construido sobre todas as entradas do vault. Persistido em `.memory/.vault/index.json` para evitar reconstrucao a cada request.

### Funcionamento

1. Na primeira busca: le todos os arquivos do vault e constroi o indice
2. Nas buscas seguintes: carrega `index.json` do disco
3. Ao criar nova entrada (`appendEntry`): atualiza o indice via `updateIndex(entry)`

### API de Busca

```typescript
search(query, { agentId?, category?, limit? }): Promise<SearchResult[]>
updateIndex(entry): Promise<void>
buildIndex(): Promise<void>
```

```typescript
interface SearchResult {
  entry: VaultEntry;
  score: number;
  snippet: string;  // ~120 chars com o trecho relevante
}
```

### Campos indexados

- `content` — texto completo da entrada
- `tags` — tags extraidas (`#react`, `#typescript`, etc.)

---

## 5. Camada 4: Injecao de Contexto (`lib/memory/inject.ts`)

Chamado em `POST /api/agents/command` ao iniciar uma nova sessao de chat.

### `buildContext(agentId, command)`

Monta o `InjectContext` com budget de 2.000 tokens:

| Fonte | Metodo | Limite |
|-------|--------|--------|
| Contexto global do projeto | `project.md` (leitura direta) | sem limite |
| Ultimo handoff | `readCategory(agentId, "handoffs")[0]` | 1 entrada |
| Decisoes relevantes | `search(command, { category: "decisions" })` | top 3 |
| Licoes relevantes | `search(command, { category: "lessons" })` | top 2 |
| Tarefas abertas | `readCategory(agentId, "tasks")` filtrado por `[ ]` | todas |
| Recovery snapshot | `recover(agentId)` | ultimas 3 msgs |

**Corte por token budget** (ordem de descarte se > 2.000 tokens):
1. Lessons descartadas primeiro
2. Decisions descartadas em segundo
3. Handoff descartado por ultimo (mais valioso)

### `buildTextBlock(ctx)`

Converte `InjectContext` em bloco de texto injetado no prompt:

```
## MEMORY CONTEXT

Project:
[conteudo de project.md]

Last Session:
[ultimo handoff]

Relevant Decisions:
- [snippet de decisao relevante]

Relevant Lessons:
- [snippet de licao relevante]

Open Tasks:
- [ ] tarefa aberta

Recovering previous session:
[user]: ...
[agent]: ...

---
```

### Fluxo completo no pipeline do agente

```
POST /api/agents/command
│
├── getChatId(agentId) ← docs/chat-sessions.json
│
├── [chatId null] → Nova sessao
│   ├── buildContext(agentId, command) → InjectContext
│   ├── buildTextBlock(ctx) → bloco de memoria
│   ├── getAgentMdcContent() ← .cursor/rules/bmad/
│   └── prompt = persona + memoria + comando do usuario
│
├── [chatId existe] → Sessao existente
│   └── prompt = comando do usuario apenas
│
└── spawn cursor-agent --resume <chatId> -- <prompt>
    └── Stream SSE → frontend
```

---

## 6. Camada 5: Extracao via LLM (`lib/memory/extract.ts`)

**Novidade v2.1.** Ao encerrar uma sessao, o sistema spawna o Cursor Agent CLI em uma **nova sessao** com o transcript da conversa e extrai memorias estruturadas automaticamente.

### Fluxo de encerramento de sessao

```
Usuario fecha janela do agente
       │
       ▼
handleCloseWithHandoff() — components/MainContent.tsx
       │
       ▼
POST /api/memory/sleep
  ├── sleep(agentId, messages, summary?)   → checkpoint + handoff manual (se summary)
  └── enqueuePending(agentId, messages, chatId?)  → .memory/.vault/pending/{agentId}.json
       │
       ▼ (trigger manual ou automatico)
POST /api/memory/extract
       │
       ▼
lib/memory/extract.ts — processPending(agentId)
  ├── le .memory/.vault/pending/{agentId}.json
  └── spawn cursor-agent NOVA SESSAO + transcript como prompt
       │
       ▼
  parse JSON defensivo (regex + slice(0, MAX))
  → appendEntry() por categoria com tag #llm-extracted
  → remove pending file
       │
       ▼
Memory Vault (.memory/{agentId}/)
  decisions.md / lessons.md / handoffs.md / tasks.md / projects.md
```

### API de Extracao (`lib/memory/extract.ts`)

```typescript
enqueuePending(agentId, messages, chatId?)   // grava pending file
parseExtractedJson(output)                   // parse defensivo do output do CLI
processPending(agentId)                      // executa extracao completa
listPendingAgents()                          // lista agentes com pending files
```

### Formato do Pending File (`.memory/.vault/pending/{agentId}.json`)

```json
{
  "agentId": "bmad-master",
  "chatId": "chat_abc123",
  "queuedAt": 1773679871839,
  "messages": [
    { "role": "user", "text": "..." },
    { "role": "agent", "text": "..." }
  ]
}
```

**Nota:** Um arquivo por agente — se `sleep()` for chamado duas vezes rapidamente, apenas a sessao mais recente e extraida (limitacao conhecida, aceita).

### Prompt de Extracao

Enviado ao Cursor CLI em sessao nova (sem `--resume`). Solicita JSON com:
- `decisions` — escolhas tecnicas/arquiteturais (max 3)
- `lessons` — bugs corrigidos, insights (max 3)
- `handoffs` — paragrafo resumo da sessao (sempre 1)
- `tasks` — itens abertos em formato checkbox (max 3)
- `projects` — contexto de projeto novo (max 3)

### Tratamento de Erros

| Cenario | Comportamento |
|---------|--------------|
| CLI nao disponivel | Pending file permanece para retry manual |
| Output nao e JSON valido | Pending file removido, sem entradas salvas |
| Timeout CLI (>30s) | Pending file permanece, erro na response |
| Sem pending file | `skipped: true` na response |

### Tag `#llm-extracted` e Janela de Veto (10 min)

Entradas criadas pela extracao LLM recebem `#llm-extracted` embutido no texto do conteudo. O `MemoryVault.tsx` detecta essas entradas e exibe:
- Badge `🤖 llm` por 10 minutos apos a criacao
- Botao `✕` para descartar rapidamente (chama `handleDelete`)

Apos 10 minutos a entrada vira entrada normal (badge some).

---

## 7. Session Lifecycle (`lib/memory/session.ts`)

```typescript
checkpoint(agentId, messages, chatId?)  // salva snapshot em .vault/checkpoints/
recover(agentId)                         // le checkpoint se < 2h, null caso contrario
sleep(agentId, messages, summary)        // salva handoff no vault (se summary nao-vazio) + checkpoint
```

**Fluxo `sleep` (v2.1):**
1. Se `summary` nao-vazio: `appendEntry(agentId, "handoffs", summary)` — persiste resumo manual
2. `checkpoint(agentId, messages)` — salva snapshot das ultimas 50 mensagens
3. *(Caller: `POST /api/memory/sleep` tambem chama `enqueuePending()` para extracao LLM)*

**Fluxo `recover`:**
- Checkpoint valido (< 2h) → `InjectContext.recovering = true` → injetado no prompt
- Checkpoint expirado ou ausente → sessao fresca

---

## 8. APIs REST

| Rota | Metodo | Descricao |
|------|--------|-----------|
| `/api/memory/vault` | GET | Lista agentes, conta categorias, le entradas |
| `/api/memory/vault` | POST | Cria nova entrada |
| `/api/memory/vault` | PUT | Atualiza entrada existente |
| `/api/memory/vault` | DELETE | Remove entrada |
| `/api/memory/search` | POST | Busca BM25 no vault |
| `/api/memory/checkpoint` | POST | Salva checkpoint de sessao (uso interno) |
| `/api/memory/sleep` | POST | Encerra sessao: checkpoint + enfileira extracao LLM |
| `/api/memory/extract` | POST | Trigger manual de extracao LLM (agente ou --all) |
| `/api/memory/migrate` | POST | Migra arquivos flat `.md` para estrutura vault |
| `/api/memory` | GET/POST | Conversas (load, save) e project init |

### `POST /api/memory/sleep` — Body

```json
{ "agentId": "bmad-master", "messages": [...], "summary": "opcional" }
```

### `POST /api/memory/extract` — Body e Response

```json
// Agente especifico
{ "agentId": "bmad-master" }
→ { "agentId": "bmad-master", "extracted": { "decisions": 2, "lessons": 1, "handoffs": 1, "tasks": 0, "projects": 0 }, "skipped": false }

// Todos os agentes com pending
{ "all": true }
→ { "results": [{ "agentId": "...", "extracted": {...}, "skipped": false }] }
```

---

## 9. Scripts

### `scripts/import-conversations.mjs` — Import por keyword

Importa o historico de conversas existente (`.memory/conversations/`) para o vault usando keyword matching.

**O que importa:** handoffs, decisions (keywords PT+EN), lessons (keywords PT+EN), projects (`_project.md`)

```bash
node scripts/import-conversations.mjs
```

### `scripts/extract-memories.mjs` — Extracao via LLM (v2.1)

Processa conversas historicas via LLM. Requer servidor Next.js rodando.

**Deduplicacao:** `.memory/.vault/extracted-sessions.json` registra sessoes ja processadas (chave = timestamp do arquivo mais antigo do grupo de sessao).

```bash
node scripts/extract-memories.mjs --agent bmad-master   # agente especifico
node scripts/extract-memories.mjs --all                 # todos os agentes
node scripts/extract-memories.mjs --all --dry-run       # preview sem salvar
```

---

## 10. UI: Memory Vault (`components/MemoryVault.tsx`)

Painel acessivel pelo botao cerebro (🧠) na TopBar. Permite:
- Navegar agentes e categorias
- Ler entradas com data e tags
- Criar, editar e deletar entradas
- Buscar por texto via BM25
- **v2.1:** Badge `🤖 llm` + botao de veto para entradas `#llm-extracted` recentes (10 min)

---

## 11. Utilitario Compartilhado (`lib/bmad/cursor-agent.ts`)

Extraido em v2.1 para uso por `command/route.ts` e `extract.ts`.

```typescript
resolveCursorAgent(): CursorAgentPaths  // localiza node.exe e index.js do Cursor CLI
getAgentEnv(): NodeJS.ProcessEnv        // env com NODE_COMPILE_CACHE e CURSOR_INVOKED_AS
```

---

## 12. Gitignore e Versionamento

| Caminho | Versionar | Razao |
|---------|-----------|-------|
| `.memory/_project.md` | Sim | Contexto curado do projeto |
| `.memory/{agentId}/` | Sim | Vault estruturado com memorias valiosas |
| `.memory/.vault/index.json` | Nao | Reconstruido automaticamente |
| `.memory/.vault/checkpoints/` | Nao | Dados volateis de sessao |
| `.memory/.vault/pending/` | Nao | Fila transiente de extracao |
| `.memory/.vault/extracted-sessions.json` | Nao | Registro de dedup do script batch |
| `.memory/conversations/` | Nao | Volume alto, dados transientes |
| `docs/chat-sessions.json` | Nao | IDs de sessao volateis |

---

## 13. Evolucao Planejada

| Fase | Feature | Prioridade | Status |
|------|---------|-----------|--------|
| v2.1 | Extracao automatica de memorias via LLM das conversas | Alta | **Implementado** |
| v2.2 | Busca semantica com embeddings (alem de BM25) | Media | Pendente |
| v2.3 | Knowledge graph — wiki-links entre memorias de agentes | Baixa | Pendente |
| v2.4 | Context profiles — ajustar injecao por tipo de tarefa | Baixa | Pendente |
| v3.0 | Sincronizacao com Obsidian vault | Baixa | Pendente |
