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

- **On-sleep automatico** — ao encerrar uma sessao de chat, `sleep()` enfileira a conversa para extracao. Se a sessao do Cursor CLI ainda esta ativa (`chatId` valido), usa `--resume` para aproveitar o contexto ja carregado no agente. Senao, spawn de sessao nova com transcript.
- **On-demand** — botao no MemoryVault UI por agente + script batch para processar conversas historicas.

Entradas extraidas sao salvas automaticamente no vault com tag `#auto-extracted` e ficam sujeitas a veto pelo usuario por 10 minutos (badge + botao de descarte rapido na UI).

---

## Arquitetura

```
TRIGGER
  sleep(agentId, msgs, summary)          → grava .vault/pending/{agentId}.json
  POST /api/memory/extract               → processa fila (UI ou script)
         │
         ▼
lib/memory/extract.ts — processPending(agentId)
  ├── le .vault/pending/{agentId}.json
  ├── chatId presente? → cursor-agent --resume <chatId>   [Opção C]
  └── chatId ausente?  → cursor-agent sessão nova + transcript [Opção B]
         │
         ▼
  Prompt de extração estruturada → parse JSON
  appendEntry() por categoria com tag #auto-extracted
  remove pending file
         │
         ▼
Memory Vault (decisions / lessons / handoffs / tasks / projects)
```

---

## Novos Arquivos

| Arquivo | Responsabilidade |
|---------|-----------------|
| `lib/memory/extract.ts` | Motor de extracao — fila, spawn CLI, parse output, save vault |
| `app/api/memory/extract/route.ts` | Endpoint REST para trigger manual (UI + script) |
| `scripts/extract-memories.mjs` | Script batch para conversas historicas |

### Arquivos Modificados

| Arquivo | Mudanca |
|---------|---------|
| `lib/memory/session.ts` | `sleep()` grava pending file apos salvar handoff |
| `components/MemoryVault.tsx` | Badge `🤖 auto` + botao de veto (10 min) para entradas `#auto-extracted` |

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

- `chatId` presente → `cursor-agent --resume <chatId>` (aproveita contexto da sessao)
- `chatId` null/ausente → sessao nova com transcript completo no prompt

---

## Prompt de Extracao

Enviado ao Cursor CLI (independente da modalidade — resume ou nova sessao):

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
```

### Parse Defensivo

```typescript
// Extrai JSON mesmo se o CLI adicionar texto extra ao redor
const jsonMatch = output.match(/\{[\s\S]*\}/);
const extracted = JSON.parse(jsonMatch[0]);
```

Cada item do array gera uma chamada `appendEntry()` separada com tag `#auto-extracted`.

---

## API — `/api/memory/extract`

### `POST /api/memory/extract`

```json
// Request — agente especifico
{ "agentId": "bmad-master" }

// Request — todos os agentes com pending
{ "all": true }

// Response
{
  "agentId": "bmad-master",
  "extracted": {
    "decisions": 2,
    "lessons": 1,
    "handoffs": 1,
    "tasks": 0,
    "projects": 0
  },
  "skipped": false
}
```

`skipped: true` quando nao ha pending file para o agente.

---

## UI — Badge de Veto no MemoryVault

Entradas com tag `#auto-extracted` criadas nos ultimos 10 minutos exibem:

```
┌─────────────────────────────────────────────┐
│ 🤖 auto  2026-03-17T15:32 · #react #api     │
│                                              │
│ Decidimos usar SSE ao invés de WebSocket...  │
│                                          [✕] │
└─────────────────────────────────────────────┘
```

- Badge `🤖 auto` calculado no frontend por: `tag === '#auto-extracted' && (Date.now() - entry.id) < 10 * 60 * 1000`
- Botao `✕` chama `DELETE /api/memory/vault` com `{ agentId, category, id }`
- Apos 10 min a entrada vira entrada normal (sem badge, sem botao extra)
- Sem campo adicional no vault — logica puramente no frontend via `entry.id` (timestamp)

---

## Script Batch — `scripts/extract-memories.mjs`

```bash
node scripts/extract-memories.mjs --agent bmad-master   # agente especifico
node scripts/extract-memories.mjs --all                 # todos os agentes
node scripts/extract-memories.mjs --all --dry-run       # preview sem salvar
```

### Fluxo Interno

1. Le `.memory/conversations/{agentId}_*.json`
2. Agrupa em sessoes por gap de 15 min (igual ao `import-conversations.mjs`)
3. Verifica `.vault/extracted-sessions.json` — pula sessoes ja processadas
4. Para cada sessao nova: grava pending file (sem `chatId`) e chama `POST /api/memory/extract`
5. Registra ID da sessao em `.vault/extracted-sessions.json` apos sucesso

### Deduplicacao

`.memory/.vault/extracted-sessions.json`:
```json
{
  "bmad-master": ["2026-03-15T23:04", "2026-03-16T10:15"],
  "dev": ["2026-03-15T22:00"]
}
```

Chave de sessao = timestamp ISO do arquivo mais antigo do grupo (mesma logica do import script).

---

## Integracao com `sleep()`

```typescript
// lib/memory/session.ts — sleep() atual
export async function sleep(agentId, messages, summary) {
  await appendEntry(agentId, "handoffs", summary);  // handoff manual (mantido)
  await checkpoint(agentId, messages);
  // NOVO: enfileira para extracao LLM
  await enqueuePending(agentId, messages, getChatId(agentId));
}
```

O handoff manual do `sleep()` atual e **mantido** — o LLM gera um segundo handoff com mais detalhes. O usuario pode deletar um dos dois via veto se preferir.

---

## Tratamento de Erros

| Cenario | Comportamento |
|---------|--------------|
| CLI nao disponivel | Log de erro, pending file permanece para retry manual |
| Output nao e JSON valido | Log de warning, nenhuma entrada salva, pending removido |
| Timeout do CLI (>30s) | Cancela spawn, pending file permanece |
| Agente sem pending file | `skipped: true` na response, sem erro |
| Extracao duplicada | Pending file sobrescrito a cada `sleep()` — processa apenas a sessao mais recente |

---

## Nao esta no escopo desta feature

- Interface de aprovacao/rejeicao granular (cada entrada individualmente) — o veto de 10 min e suficiente para v2.1
- Extracao em tempo real durante a conversa (streaming)
- Integracao com Claude API ou outro LLM externo
- Extracao de imagens ou arquivos anexados na conversa
