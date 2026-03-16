# Memory Vault — Design Spec

**Data:** 2026-03-16
**Status:** Aprovado
**Inspiração:** [ClawVault](https://github.com/Versatly/clawvault)
**Abordagem:** Reimplementação nativa (Opção B) — ClawVault como inspiração de design, não dependência

---

## Problema

O sistema de memória atual usa um único arquivo `.md` flat por agente (`.memory/{agentId}.md`), sem categorias, sem busca, sem ciclo de sessão estruturado. As memórias crescem indefinidamente sem distinção entre decisões técnicas, lições aprendidas, tarefas abertas ou contexto de handoff.

---

## Solução

Vault estruturado por categorias + busca BM25 + ciclo de sessão automático (wake/sleep/checkpoint/recover) + dashboard visual integrado à UI pixel art.

---

## 1. Estrutura do Vault (File System)

```
.memory/
├── _project.md                  # contexto global compartilhado (mantido)
├── {agentId}/                   # nova estrutura: pasta por agente
│   ├── decisions.md             # decisões técnicas e estratégicas
│   ├── lessons.md               # lições aprendidas, padrões descobertos
│   ├── tasks.md                 # tarefas ativas do agente
│   ├── projects.md              # projetos e contexto de longo prazo
│   └── handoffs.md              # contexto de transição entre sessões
├── conversations/               # mantido — histórico JSON (gitignored)
└── .vault/                      # estado interno (gitignored — adicionar ao .gitignore)
    ├── index.json               # índice BM25 (minisearch)
    └── checkpoints/
        └── {agentId}.json       # último checkpoint de sessão
```

### Formato de entrada

Cada entrada usa um header `## {date} · {#tags}` seguido do conteúdo em markdown. O campo `date` no formato `YYYY-MM-DD-HH:mm` é o identificador único da entrada dentro de uma categoria + agente. Para evitar colisão de datas (múltiplas entradas no mesmo minuto), o identificador real é um timestamp Unix em milissegundos — o header exibe data formatada, mas o ID interno é `Date.now().toString()`.

```markdown
## 2026-03-16T14:32 · #architecture #nextjs

Decidido usar SSE ao invés de WebSocket para streaming de respostas dos agentes.
Next.js API Routes suportam ReadableStream nativamente; comunicação unidirecional é suficiente.

---
```

Cada entrada é separada por `---`. Tags são opcionais, inline com `#tag`.

### Migração

Os `.memory/{agentId}.md` existentes são lidos por `migrate.ts`, que classifica cada seção na categoria correspondente. **Guard de idempotência:** antes de migrar um agente, verifica se `.memory/{agentId}.md.bak` já existe — se sim, pula. Mantém arquivo original como `.memory/{agentId}.md.bak` após migração bem-sucedida. `POST /api/memory/migrate` retorna lista de agentes migrados e agentes pulados.

---

## 2. Camada de Backend (`lib/memory/`)

```
lib/memory/
├── types.ts       # tipos canônicos: VaultEntry, VaultCategory, Checkpoint, ConversationMessage
├── vault.ts       # CRUD: read/write/append por agente + categoria (com write serialization)
├── search.ts      # BM25 com minisearch — indexa vault, busca por relevância
├── session.ts     # wake / sleep / checkpoint / recover
├── inject.ts      # monta bloco de contexto para injeção no prompt do Cursor CLI
└── migrate.ts     # migração one-shot dos .md flat para nova estrutura
```

### `types.ts` — tipos canônicos

`ConversationMessage` é **movido** de `components/MainContent.tsx` para `lib/memory/types.ts` e re-exportado em `MainContent.tsx`. Isso resolve a dependência circular e permite que `Checkpoint` e a API route usem o tipo sem importar componentes cliente.

```typescript
// lib/memory/types.ts

export type VaultCategory = "decisions" | "lessons" | "tasks" | "projects" | "handoffs";

// Movido de components/MainContent.tsx
export interface ConversationMessage {
  role: "user" | "agent";
  text: string;
  internal?: boolean;  // true = mensagem interna (ex: handoff summary), não renderizada na UI
}

export interface VaultEntry {
  id: string;           // timestamp em ms (string) — identificador único
  date: string;         // ISO datetime formatado para display
  content: string;      // conteúdo markdown
  tags: string[];       // extraídas do conteúdo (#tag)
  agentId: string;
  category: VaultCategory;
}

export interface Checkpoint {
  agentId: string;
  savedAt: number;      // Date.now() — timestamp numérico para comparação direta
  messages: ConversationMessage[];
  chatId?: string;
}

export interface SearchResult {
  entry: VaultEntry;
  score: number;
  snippet: string;
}

export interface InjectContext {
  projectContext: string;
  handoff?: string;
  decisions: SearchResult[];
  lessons: SearchResult[];
  tasks: string[];
  tokenEstimate: number;
}
```

### `vault.ts`

- `readCategory(agentId, category)` → `VaultEntry[]`
- `appendEntry(agentId, category, content, tags?)` → grava no `.md` + chama `search.updateIndex(entry)`
- `updateEntry(agentId, category, id, newContent)` → substitui entrada pelo ID (timestamp)
- `deleteEntry(agentId, category, id)` → remove entrada pelo ID
- `listAgents()` → lista todos os agentIds com vault existente
- `getCategoryCounts(agentId)` → `Record<VaultCategory, number>`

**Concorrência:** `vault.ts` mantém e **exporta** uma `writeQueue: Promise<void>` em memória (module-level). Todo `appendEntry`, `updateEntry` e `deleteEntry` é enfileirado nessa promise chain. `appendEntry` chama `search.updateIndex(entry)` **internamente**, dentro da mesma task enfileirada — garantindo que write no `.md` e update do índice BM25 sejam atômicos e serializados. `search.ts` não mantém queue própria; toda serialização passa pelo `writeQueue` de `vault.ts`.

### `search.ts`

- Usa `minisearch` (npm, ~10kb, zero deps, BM25 nativo)
- **Inicialização lazy:** na primeira chamada a `search()` ou `buildIndex()`, verifica se `index.json` existe em disco. Se sim, carrega; se não, indexa o vault do zero. Isso garante que restarts do servidor Next.js (incluindo hot reload no dev) sempre partem de um índice válido.
- `buildIndex()` → indexa todo o vault, persiste em `.vault/index.json`
- `updateIndex(entry)` → atualiza índice na memória + persiste — chamado internamente por `vault.appendEntry()`, nunca diretamente pelas routes
- `search(query, options?)` → `SearchResult[]` rankeados por BM25
  - `options.agentId?` — filtra por agente
  - `options.category?` — filtra por categoria
  - `options.limit?` — default 10

### `session.ts`

- `wake(agentId)` → carrega vault + verifica checkpoint recente. **Não executa BM25** — retorna dados brutos do vault. A query BM25 acontece em `inject.buildContext()` no momento do envio do comando.
- `sleep(agentId, messages, summary)` → recebe o texto do handoff já gerado (ver seção 5) + salva em `handoffs.md` + grava checkpoint final
- `checkpoint(agentId, messages, chatId?)` → snapshot em `.vault/checkpoints/{agentId}.json` com `savedAt: Date.now()`
- `recover(agentId)` → lê último checkpoint; se `Date.now() - checkpoint.savedAt < 7_200_000` (2h em ms), retorna snapshot

### `inject.ts`

Chamado por `/api/agents/command` **no momento do envio do comando**, não no abrir da bubble.

**Algoritmo:**
1. Lê `_project.md` completo
2. Lê último entry de `handoffs.md` do agente
3. `search.search(command, { agentId, category: "decisions", limit: 3 })`
4. `search.search(command, { agentId, category: "lessons", limit: 2 })`
5. Lê linhas com `[ ]` de `tasks.md`
6. Estima tokens: `Math.ceil(totalChars / 4)`
7. Se > 2000 tokens, corta em ordem: lessons → decisions → handoff (handoff é o mais valioso — cortado por último; `_project` + tasks nunca cortados)
8. Monta bloco `MEMORY CONTEXT`

**Bloco gerado:**

```
---
MEMORY CONTEXT
Project: {_project.md}

Last Session ({date}):
- {handoff bullet 1}
- {handoff bullet 2}

Relevant Decisions:
- {decision snippet 1}
- {decision snippet 2}

Open Tasks:
- [ ] {task 1}
---
```

### `migrate.ts`

- Para cada `{agentId}.md` em `.memory/`:
  - Verifica se `.bak` já existe **OU** se o diretório `.memory/{agentId}/` já existe → pula se qualquer condição for verdadeira (idempotência dupla: protege contra re-run após deleção manual do `.bak`)
  - Mapeia seções para categorias:
    - `## Decisões Técnicas` → `decisions`
    - `## Notas de Sessão` / `## Contexto de Projeto` → `lessons`
    - `## Preferências do Utilizador` → `lessons`
    - Seções não mapeadas → `lessons` (fallback)
  - Grava entradas em `{agentId}/` com `id` = mtime do arquivo ou timestamp atual
  - Renomeia `.md` para `.md.bak`
- Retorna `{ migrated: string[], skipped: string[] }`

**Nova dependência:** `minisearch` — BM25, ~10kb, zero deps, Node.js. [npmjs.com/package/minisearch](https://www.npmjs.com/package/minisearch)

---

## 3. API Routes

Expansão do `/api/memory` existente. Rotas atuais mantidas para compatibilidade total.

| Rota | Método | Parâmetros | Função |
|------|--------|------------|--------|
| `/api/memory/vault` | GET | `?agentId=&category=` | Lista entradas de uma categoria |
| `/api/memory/vault` | POST | `{ agentId, category, content, tags? }` | Append de nova entrada |
| `/api/memory/vault` | PUT | `{ agentId, category, id, content }` | Edita entrada pelo ID |
| `/api/memory/vault` | DELETE | `{ agentId, category, id }` | Remove entrada pelo ID |
| `/api/memory/search` | GET | `?q=&agentId?=&category?=&limit?=` | Busca BM25 |
| `/api/memory/checkpoint` | POST | `{ agentId, messages, chatId? }` | Salva checkpoint |
| `/api/memory/checkpoint` | GET | `?agentId=` | Recupera último checkpoint |
| `/api/memory/migrate` | POST | `{}` | Migração one-shot com idempotência |

**Rotas mantidas (compatibilidade):**

| Rota | Método | Action |
|------|--------|--------|
| `/api/memory` | GET | `?action=conversations` |
| `/api/memory` | POST | `save-conversation`, `save-conversations`, `append-memory`, `init-project` |

---

## 4. Memory Dashboard (UI)

Modal fullscreen acessível via botão 🧠 na TopBar.

### Prop threading

`Layout.tsx` gerencia `const [vaultOpen, setVaultOpen] = useState(false)` e passa `onOpenVault={() => setVaultOpen(true)}` para `TopBar`. `TopBar` recebe a nova prop e renderiza o botão 🧠.

### Layout

```
┌─────────────────────────────────────────────────────────────┐
│  🧠 MEMORY VAULT                          [ busca BM25... ] │
├──────────────┬──────────────────────────────────────────────┤
│  AGENTS      │  BMAD MASTER  >  decisions                   │
│  ─────────   │  ────────────────────────────────────────    │
│  bmad-master │  [+ Nova entrada]                            │
│  architect   │                                              │
│  analyst     │  2026-03-15T14:32  #architecture #sse        │
│  pm          │  Decidido usar SSE ao invés de WebSocket...  │
│  dev         │  [editar] [deletar]                          │
│  ...         │                                              │
│              │  2026-03-12T09:11  #cursor #cli              │
│  CATEGORIES  │  Cursor Agent CLI resolvido via LOCALAPPDATA │
│  ─────────   │  [editar] [deletar]                          │
│  decisions 4 │                                              │
│  lessons  2  │                                              │
│  tasks    1  │                                              │
│  projects 0  │                                              │
│  handoffs 3  │                                              │
└──────────────┴──────────────────────────────────────────────┘
```

### Funcionalidades

- **Coluna esquerda:** lista de agentes + seleção de categoria com badge de contagem
- **Coluna direita:** entradas ordenadas por data (mais recente primeiro)
- **Busca BM25 global:** campo no topo, resultados mostram agente + categoria + snippet
- **Inline editor:** clique em "editar" abre textarea com conteúdo atual; salva via PUT pelo ID
- **Nova entrada:** form com textarea de conteúdo + campo de tags opcionais
- **Pixel art:** estilo consistente com `globals.css` — fonte VT323, bordas sólidas, cores do design system

### Novo componente

`components/MemoryVault.tsx` — modal standalone, acessado via `vaultOpen` state em `Layout.tsx`.

---

## 5. Ciclo de Sessão (Wake / Sleep / Checkpoint / Recover)

Integração transparente — zero interação manual necessária.

### Wake (abrir SpeechBubble)

Wake cuida de **recuperação e carregamento de vault**. A injeção BM25 acontece depois, no momento do envio do primeiro comando.

```
openBubble(agentId)
  → session.recover(agentId)
      → Se (Date.now() - checkpoint.savedAt) < 7_200_000:
            → agendaContexto de recuperação no próximo sendToAgent
      → Senão: nada
  → (bubble aberta, aguardando input do usuário)

sendToAgent(agentId, command)   ← aqui acontece o BM25
  → inject.buildContext(agentId, command)
  → contexto injetado no prompt do Cursor CLI
```

### Checkpoint (auto-save 30s — integrado ao existente)

```
autoSaveInterval (30s)
  → POST /api/memory  (save-conversations — mantido)
  → POST /api/memory/checkpoint  { agentId, messages, chatId }  ← novo, para cada bubble aberta
```

### Sleep (fechar SpeechBubble) — mecanismo de silent send

O `SpeechBubbleOverlay` recebe um novo callback `onCloseWithHandoff(agentId)` distinto do `onDismiss` existente. O botão de fechar (×) chama `onCloseWithHandoff` em vez de `onDismiss` diretamente.

Em `MainContent`, `onCloseWithHandoff(agentId)` executa:

```
onCloseWithHandoff(agentId)
  → Se conversations[agentId].length >= 3:
      → Gera handoff via POST /api/agents/command com:
            command: "__internal:handoff-summary__"
            flag: internalCommand = true
        → A route reconhece o prefixo __internal: e não salva na conversa exibida
        → Resposta retornada como JSON normal (não SSE), sem atualizar agentResponses
        → vault.appendEntry(agentId, "handoffs", summary)
  → session.checkpoint(agentId, messages)
  → dismissResponse(agentId)   ← fecha a bubble
```

**Mensagens internas:** `ConversationMessage.internal = true` marca a mensagem como interna. `SpeechBubbleOverlay` filtra `msg.internal !== true` ao renderizar o chat thread. As mensagens internas não são salvas no histórico de conversas persistido (filtradas antes do `save-conversations`).

### Before unload — checkpoint de emergência

O handler `handleBeforeUnload` existente em `MainContent` é estendido:

```
handleBeforeUnload()
  → navigator.sendBeacon('/api/memory', save-conversations)  ← mantido
  → Para cada agentId com bubble aberta:
        // sendBeacon requer Blob para payload JSON
        navigator.sendBeacon('/api/memory/checkpoint',
          new Blob([JSON.stringify({ agentId, messages })], { type: 'application/json' })
        )  ← novo
```

(Sem geração de handoff summary — não há tempo; apenas checkpoint dos dados brutos.)

### Recover (bubble aberta + chatId existe + conversa vazia)

```
openBubble(agentId) + chatId exists + conversations[agentId].length === 0
  → GET /api/memory/checkpoint?agentId=
  → Se (Date.now() - checkpoint.savedAt) < 7_200_000:
        → agendaInject.buildContext vai incluir bloco "Recovering previous session"
  → Senão:
        → fluxo normal de wake
```

---

## 6. Injeção de Contexto

`inject.buildContext(agentId, command)` substitui `loadMemoryBank(agentId)` em `/api/agents/command/route.ts`. É chamado **por envio de comando**, com o texto do usuário como query BM25.

### Algoritmo

1. Lê `_project.md` completo
2. Lê último entry de `handoffs.md` do agente
3. `search.search(command, { agentId, category: "decisions", limit: 3 })`
4. `search.search(command, { agentId, category: "lessons", limit: 2 })`
5. Lê linhas `[ ]` de `tasks.md`
6. Estima tokens: `Math.ceil(totalChars / 4)`
7. Se > 2000 tokens, aplica cortes em ordem: lessons (remove primeiro) → decisions (remove segundo) → handoff (remove por último); `_project` e tasks nunca cortados
8. Se `recover` sinalizou sessão recente: adiciona bloco "Recovering previous session: {snapshot}"
9. Monta bloco `MEMORY CONTEXT`

### Integração com `/api/agents/command`

```typescript
// app/api/agents/command/route.ts (trecho modificado)

// Antes:
const memoryContext = await loadMemoryBank(agentId);

// Depois:
const memoryContext = await buildContext(agentId, command);
```

---

## 7. Alterações no `.gitignore`

```
# Memory Vault internals (adicionar ao .gitignore existente)
.vault/
.memory/conversations/
.memory/**/*.bak
```

---

## Resumo de Componentes

| Componente | Tipo | Novo/Modificado |
|------------|------|----------------|
| `lib/memory/types.ts` | Tipos canônicos (incl. ConversationMessage) | Novo |
| `lib/memory/vault.ts` | CRUD vault com write queue | Novo |
| `lib/memory/search.ts` | BM25 minisearch com lazy init | Novo |
| `lib/memory/session.ts` | Lifecycle | Novo |
| `lib/memory/inject.ts` | Context builder BM25-ranked | Novo |
| `lib/memory/migrate.ts` | Migração idempotente | Novo |
| `app/api/memory/vault/route.ts` | API Route | Novo |
| `app/api/memory/search/route.ts` | API Route | Novo |
| `app/api/memory/checkpoint/route.ts` | API Route | Novo |
| `app/api/memory/migrate/route.ts` | API Route | Novo |
| `components/MemoryVault.tsx` | UI Modal fullscreen | Novo |
| `components/TopBar.tsx` | + botão 🧠 + prop `onOpenVault` | Modificado |
| `components/Layout.tsx` | + `vaultOpen` state + `MemoryVault` | Modificado |
| `components/SpeechBubbleOverlay.tsx` | + callback `onCloseWithHandoff` | Modificado |
| `components/MainContent.tsx` | wake/sleep/checkpoint + silent send | Modificado |
| `app/api/agents/command/route.ts` | `buildContext` + `__internal:` prefix | Modificado |
| `lib/bmad/memory-bank.ts` | `loadMemoryBank` substituído por `inject.buildContext` | Modificado |
| `.gitignore` | + `.vault/`, `*.bak` | Modificado |
| `package.json` | + `minisearch` | Modificado |

---

## Dependência

- **`minisearch`** — BM25 full-text search, ~10kb, zero dependências, funciona em Node.js. [npmjs.com/package/minisearch](https://www.npmjs.com/package/minisearch)
