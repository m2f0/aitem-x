# Memory Auto-Extract — Design Spec (v2.1)

**Data:** 2026-03-17
**Status:** Aprovado
**Feature:** Extracao automatica de memorias via LLM das conversas
**Prioridade:** Alta

---

## Problema

O sistema de memoria atual popula o vault de duas formas:
1. **Manual** — usuario cria entradas pelo MemoryVault UI
2. **Import por keyword** — `import-conversations.mjs` usa regex para detectar decisoes e licoes

O approach de keyword matching e fragil (falsos negativos, sem entendimento semantico) e nao gera `tasks` nem `projects`. A v2.1 substitui/complementa essa logica com extracao via LLM usando o Cursor Agent CLI ja disponivel.

---

## Solucao

Extracao hibrida com duas modalidades:

- **On-sleep automatico** — ao encerrar uma sessao de chat, `sleep()` recebe o `chatId` como parametro e grava um pending file. O processador de extracao spawna uma **nova sessao** do Cursor CLI com o transcript da conversa como contexto (ver decisao de escopo abaixo).
- **On-demand** — botao no MemoryVault UI por agente + script batch para processar conversas historicas.

Entradas extraidas sao salvas automaticamente no vault com tag `#llm-extracted` e ficam sujeitas a veto pelo usuario por 10 minutos (badge + botao de descarte rapido na UI).

### Decisao de Escopo: Remocao do `--resume` (Option C)

A ideia de reutilizar o `chatId` existente via `cursor-agent --resume` foi descartada para v2.1 pelo seguinte motivo: o prompt de extracao ("Analyze this conversation...") seria adicionado ao historico da sessao do agente, poluindo o contexto de conversas futuras do usuario com aquele agente. Em v2.1, **toda extracao usa sessao nova** com o transcript como input. O `--resume` pode ser reavaliado em v2.2 se for adicionado um mecanismo de sessao efemera.

---

## Arquitetura

```
TRIGGER (com chatId passado pelo caller)
  sleep(agentId, msgs, summary, chatId?)   → grava .memory/.vault/pending/{agentId}.json
  POST /api/memory/extract                 → processa fila (UI ou script)
         │
         ▼
lib/memory/extract.ts — processPending(agentId)
  ├── le .memory/.vault/pending/{agentId}.json
  └── spawn cursor-agent nova sessao + transcript completo no prompt
         │
         ▼
  Prompt de extracao estruturada
  → parse JSON defensivo
  → appendEntry() por categoria com tag #llm-extracted
  → remove pending file
         │
         ▼
Memory Vault (.memory/{agentId}/)
  decisions.md / lessons.md / handoffs.md / tasks.md / projects.md
```

**Nota:** O pending file usa um arquivo unico por agente (`.memory/.vault/pending/{agentId}.json`). Se `sleep()` e chamado duas vezes rapidamente para o mesmo agente (ex: duas abas fechadas), apenas a segunda sessao e extraida. Isso e uma limitacao conhecida e aceita para v2.1 (YAGNI — fila multi-sessao e complexidade desnecessaria agora).

---

## Novos Arquivos

| Arquivo | Responsabilidade |
|---------|-----------------|
| `lib/memory/extract.ts` | Motor de extracao — `enqueuePending()`, spawn CLI, parse output, save vault |
| `lib/bmad/cursor-agent.ts` | Extrai `resolveCursorAgent()` de `command/route.ts` para uso compartilhado |
| `app/api/memory/extract/route.ts` | Endpoint REST para trigger manual (UI + script) |
| `app/api/memory/sleep/route.ts` | Endpoint que o frontend chama ao encerrar sessao — orquestra `sleep()` + `enqueuePending()` |
| `scripts/extract-memories.mjs` | Script batch para conversas historicas |

### Arquivos Modificados

| Arquivo | Mudanca |
|---------|---------|
| `lib/memory/session.ts` | `sleep()` pula `appendEntry` se `summary` for string vazia (minima, retrocompativel) |
| `app/api/agents/command/route.ts` | Importa `resolveCursorAgent` de `lib/bmad/cursor-agent.ts` (remove definicao local) |
| `components/MemoryVault.tsx` | Badge `🤖 llm` + botao de veto (10 min) para entradas `#llm-extracted` |
| `components/MainContent.tsx` | `handleCloseWithHandoff` simplificada: chama `POST /api/memory/sleep` (aposenta checkpoint + `__internal:handoff-summary__`) |

---

## Ponto de Trigger de `sleep()` — Novo Endpoint

**Problema de design:** `session.ts` nao pode chamar `enqueuePending()` de `extract.ts` — isso criaria uma dependencia de camada (`lib/memory/session` → `lib/memory/extract`). E `session.ts` nao pode chamar `getChatId()` de `lib/bmad/chat-sessions` — dependencia cruzada entre `lib/memory/` e `lib/bmad/`.

**Solucao:** Um novo endpoint `POST /api/memory/sleep` que fica na **camada de API** (que ja importa de ambas as libs) e orquestra as duas chamadas:

```typescript
// app/api/memory/sleep/route.ts
import { sleep } from "@/lib/memory/session";      // ok — API importa lib/memory
import { enqueuePending } from "@/lib/memory/extract"; // ok — API importa lib/memory
import { getChatId } from "@/lib/bmad/chat-sessions";  // ok — API importa lib/bmad

export async function POST(req: NextRequest) {
  const { agentId, messages, summary } = await req.json();
  const chatId = getChatId(agentId);               // obtido aqui, nao em session.ts

  await sleep(agentId, messages, summary);          // handoff manual + checkpoint
  await enqueuePending(agentId, messages, chatId);  // grava pending file para extracao LLM

  return NextResponse.json({ ok: true });
}
```

**Quem chama:** `components/MainContent.tsx` — funcao `handleCloseWithHandoff`. Hoje essa funcao faz duas coisas:
1. `POST /api/memory/checkpoint` — salva checkpoint
2. `streamCommandToAgent("__internal:handoff-summary__")` — **fluxo quebrado** (flag `internalCommand` nunca e enviado pelo frontend, o backend nunca entra no branch interno)

Em v2.1, `handleCloseWithHandoff` e **simplificada**: substitui as duas chamadas por uma unica `POST /api/memory/sleep`. O fluxo `__internal:handoff-summary__` e **aposentado** — a extracao LLM em `extract.ts` gera o handoff real de forma mais precisa.

**`summary` e opcional no endpoint `/sleep`:** como o fluxo de summary estava quebrado, o parametro passa a ser `string | undefined`. Se ausente, `sleep()` nao gera handoff manual — apenas checkpoint. O handoff vem da extracao LLM subsequente.

```typescript
// app/api/memory/sleep/route.ts
export async function POST(req: NextRequest) {
  const { agentId, messages, summary } = await req.json();
  const chatId = getChatId(agentId);

  await sleep(agentId, messages, summary ?? "");  // summary opcional
  await enqueuePending(agentId, messages, chatId);

  return NextResponse.json({ ok: true });
}
```

**`session.ts` — `sleep()` com summary vazio:** se `summary` for string vazia, `appendEntry(agentId, "handoffs", "")` cria uma entrada vazia. Para evitar isso, `sleep()` deve pular o `appendEntry` se `summary` estiver vazio:

```typescript
export async function sleep(agentId, messages, summary) {
  if (summary) await appendEntry(agentId, "handoffs", summary);  // pula se vazio
  await checkpoint(agentId, messages);
}
```

Essa mudanca em `session.ts` e minima e retrocompativel — testes existentes passam summary nao-vazio.

**`session.ts` nao muda de assinatura.** `sleep()` permanece com 3 parametros (agentId, messages, summary).

---

## Formato do Pending File

Caminho: `.memory/.vault/pending/{agentId}.json`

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

`chatId` e armazenado para referencia futura (ex: v2.2 com sessao efemera), mas nao usado para `--resume` em v2.1.

---

## Prompt de Extracao

Enviado ao Cursor CLI em **sessao nova** (sem `--resume`):

```
Analyze this conversation and extract structured memories.
Output ONLY valid JSON in this exact format — no markdown, no explanation:

{
  "decisions": ["..."],
  "lessons": ["..."],
  "handoffs": ["One paragraph summary of what was done and what comes next"],
  "tasks": ["- [ ] task description"],
  "projects": ["..."]
}

Rules:
- decisions: technical or architectural choices made ("we decided", "vamos usar", "escolhemos")
- lessons: bugs fixed, insights, things learned ("the problem was", "aprendi", "fix:")
- handoffs: ONE summary paragraph of the session (always generate this)
- tasks: open action items in checkbox format
- projects: new project context or goals identified
- Empty array [] if nothing found for a category
- Max 3 items per category except handoffs (always 1)

Conversation:
{transcript}
```

### Parse Defensivo + Limite de Entradas

```typescript
// Extrai JSON mesmo se o CLI adicionar texto extra
const jsonMatch = output.match(/\{[\s\S]*\}/);
const extracted = JSON.parse(jsonMatch[0]);

// Enforce max 3 items no servidor (nao confiar apenas no LLM)
const MAX = 3;
extracted.decisions = (extracted.decisions ?? []).slice(0, MAX);
extracted.lessons   = (extracted.lessons   ?? []).slice(0, MAX);
extracted.tasks     = (extracted.tasks     ?? []).slice(0, MAX);
extracted.projects  = (extracted.projects  ?? []).slice(0, MAX);
extracted.handoffs  = (extracted.handoffs  ?? []).slice(0, 1);
```

Cada item gera uma chamada `appendEntry()` separada. A tag `#llm-extracted` e **embutida no texto do conteudo** (ex: `"Decidimos usar SSE #llm-extracted"`), nao passada como parametro separado. Isso garante que a tag sobreviva a edicoes futuras via `updateEntry()`, que re-extrai tags do conteudo via regex `/#(\w+)/g`.

### Timeout

O spawn de extracao usa `timeout: 30_000` ms (distinto do timeout de 300s usado nos comandos normais de agente).

---

## API — `/api/memory/extract`

### `POST /api/memory/extract` — agente especifico

```json
// Request
{ "agentId": "bmad-master" }

// Response
{
  "agentId": "bmad-master",
  "extracted": { "decisions": 2, "lessons": 1, "handoffs": 1, "tasks": 0, "projects": 0 },
  "skipped": false
}
```

### `POST /api/memory/extract` — todos os agentes

```json
// Request
{ "all": true }

// Response
{
  "results": [
    { "agentId": "bmad-master", "extracted": { "decisions": 2, "lessons": 1, "handoffs": 1, "tasks": 0, "projects": 0 }, "skipped": false },
    { "agentId": "dev",         "extracted": null, "skipped": true },
    { "agentId": "game-designer", "extracted": null, "skipped": false, "error": "CLI timeout" }
  ]
}
```

- `skipped: true` — nao havia pending file
- `error` — presente apenas quando a extracao falhou; `extracted` e `null` nesses casos

---

## UI — Badge de Veto no MemoryVault

Entradas com tag `#llm-extracted` criadas nos ultimos 10 minutos exibem:

```
┌─────────────────────────────────────────────┐
│ 🤖 llm  2026-03-17T15:32 · #react #api      │
│                                              │
│ Decidimos usar SSE ao invés de WebSocket...  │
│                                          [✕] │
└─────────────────────────────────────────────┘
```

- Badge calculado no frontend: `tags.includes('llm-extracted') && (Date.now() - Number(entry.id)) < 10 * 60 * 1000`
- Botao `✕` chama `DELETE /api/memory/vault` com `{ agentId, category, id }`
- Apos 10 min a entrada vira entrada normal (badge some, botao extra desaparece)
- Sem campo adicional no vault — logica puramente via `entry.id` (timestamp de criacao)

**Nota sobre `#auto-extracted`:** O script existente `import-conversations.mjs` usa a tag `auto-extracted`. A nova feature usa `llm-extracted` para distinguir entradas extraidas por LLM das extraidas por keyword matching. Nao ha conflito entre as duas tags.

---

## Script Batch — `scripts/extract-memories.mjs`

**Pre-requisito:** servidor Next.js rodando em `http://localhost:3000`. O script falha rapido com mensagem clara se o endpoint nao responder.

```bash
node scripts/extract-memories.mjs --agent bmad-master   # agente especifico
node scripts/extract-memories.mjs --all                 # todos os agentes
node scripts/extract-memories.mjs --all --dry-run       # preview sem salvar
```

### Fluxo Interno

1. Verifica disponibilidade do servidor (`GET /api/memory/vault`) — falha rapido se offline
2. Le `.memory/conversations/{agentId}_*.json`
3. Agrupa em sessoes por gap de 15 min (igual ao `import-conversations.mjs`)
4. Verifica `.memory/.vault/extracted-sessions.json` — pula sessoes ja processadas
5. Para cada sessao nova: grava pending file (sem chatId ativo) e chama `POST /api/memory/extract`
6. Registra ID da sessao em `.memory/.vault/extracted-sessions.json` apos sucesso (mesmo em extracao vazia)

### Deduplicacao

`.memory/.vault/extracted-sessions.json`:
```json
{
  "bmad-master": [1773679871839, 1773691234567],
  "dev": [1773650000000]
}
```

**Chave de sessao = `queuedAt` do pending file** (timestamp numerico gerado no momento do `enqueuePending()`). Apos processamento com sucesso, o `queuedAt` e registrado neste arquivo. Re-execucoes do script pula sessoes cujo `queuedAt` ja consta na lista.

**Comportamento em falha parcial (`--all`):** o script continua para os proximos agentes mesmo se um falhar, reportando o erro na saida. Sessoes que falharam nao sao registradas em `extracted-sessions.json` e podem ser retentadas na proxima execucao.

---

## Tratamento de Erros

| Cenario | Comportamento |
|---------|--------------|
| CLI nao disponivel | Log de erro, pending file permanece para retry manual via UI |
| Output nao e JSON valido | Log de warning, nenhuma entrada salva, pending file removido |
| Timeout CLI (>30s) | Cancela spawn, pending permanece, `error` na response |
| Sem pending file para agente | `skipped: true` na response, sem erro |
| sleep() chamado duas vezes rapido | Pending file sobrescrito — apenas sessao mais recente e extraida (limitacao conhecida) |
| Servidor offline (script batch) | Falha rapido com mensagem de erro clara |

---

## Nao esta no escopo desta feature (v2.1)

- `--resume` com sessao existente (reavaliado em v2.2 com sessao efemera)
- Aprovacao granular por entrada (o veto de 10 min e suficiente)
- Extracao em tempo real durante a conversa (streaming)
- Integracao com Claude API ou outro LLM externo
- Extracao de imagens ou arquivos anexados
- Fila multi-sessao por agente (pending file unico por agente e intencional)
