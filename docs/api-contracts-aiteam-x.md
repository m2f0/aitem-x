# Catálogo de Contratos da API — 4AITEAM-X

Documentação gerada a partir dos handlers em `app/api/`. Todas as rotas são servidas pelo mesmo host da aplicação Next.js (BFF); não há middleware de autenticação HTTP explícito nos arquivos analisados — a proteção é por origem (localhost) ou convenção (`internalCommand`) onde indicado.

---

## Resumo dos Endpoints

| Método | Caminho | Autenticação / Restrição | Finalidade |
|--------|---------|---------------------------|------------|
| GET | `/api/agents` | Nenhuma | Lista agentes BMAD mapeados com sprint e sessão |
| POST | `/api/agents/command` | `internalCommand`: apenas localhost; demais: sem auth | Envia comando ao agente (CLI ou ACP); resposta SSE ou JSON |
| GET | `/api/agents/menus` | Nenhuma | Menus de agentes extraídos das personas |
| GET | `/api/acp/models` | Nenhuma | Modelos disponíveis via Cursor ACP |
| GET | `/api/bridge` | Nenhuma | Saúde do cliente ACP (JSON-RPC sobre stdio) |
| GET | `/api/config` | Nenhuma | Configuração BMAD (`config.yaml`) |
| GET | `/api/memory` | Nenhuma | Conversas ou memory bank por query |
| POST | `/api/memory` | Nenhuma | Salvar conversas, anexar memória ou inicializar projeto |
| GET | `/api/memory/checkpoint` | Nenhuma | Recupera checkpoint de sessão por agente |
| POST | `/api/memory/checkpoint` | Nenhuma | Grava checkpoint de mensagens |
| GET | `/api/memory/compact` | Nenhuma | Última compactação registrada |
| POST | `/api/memory/compact` | Apenas localhost | Executa compactação de memória/vault |
| POST | `/api/memory/migrate` | Apenas localhost | Migra arquivos `.md` legados para o vault |
| GET | `/api/memory/search` | Nenhuma | Busca textual no índice do vault |
| GET | `/api/memory/vault` | Nenhuma | Lista agentes, contagens ou entradas por categoria |
| POST | `/api/memory/vault` | Nenhuma | Cria entrada no vault |
| PUT | `/api/memory/vault` | Nenhuma | Atualiza entrada do vault |
| DELETE | `/api/memory/vault` | Nenhuma | Remove entrada do vault |
| GET | `/api/session` | Nenhuma | Lê estado de workflow/sessão persistido |
| POST | `/api/session` | Nenhuma | Ativa workflow ou limpa sessão |
| GET | `/api/session/stream` | Nenhuma | SSE com estado da sessão e heartbeats |
| GET | `/api/sprint` | Nenhuma | Lê `sprint-status.yaml` |
| POST | `/api/sprint` | Nenhuma | Atualiza status de uma história |
| POST | `/api/terminal/execute` | Apenas localhost | Executa shell e transmite stdout/stderr via SSE |
| GET | `/api/version/check` | Nenhuma | Verifica atualização disponível no npm registry |
| GET | `/api/workflows` | Nenhuma | Manifesto de workflows BMAD |

---

## Detalhamento por Rota

### `GET /api/agents`

**Parâmetros:** nenhum
**Resposta (JSON):**

- Sucesso `200`: `{ agents, session, raw }` — `agents` vem de `mapAgentsToStatus`; `session` do estado persistido; `raw` lista BMAD bruta do manifesto.
- Erro `500`: `{ error: "Failed to load agents" }`

**Descrição:** Agrega manifesto de agentes, sprint e sessão para o dashboard.

---

### `POST /api/agents/command`

**Corpo (JSON):**

| Campo | Tipo | Obrigatório | Observações |
|-------|------|-------------|-------------|
| `agentId` | `string` | sim | Regex `^[\w\-]+$`, máx. 64 caracteres |
| `command` | `string` | sim* | Máx. 32 000 caracteres; *omitido se `action === "clear-session"` |
| `action` | `string` | não | `"clear-session"` → limpa `chatId` do agente |
| `modelId` | `string` | não | Deve estar em `MODEL_OPTIONS` ou ser modelo ACP |
| `internalCommand` | `boolean` | não | Se `true`, só aceito de localhost |
| `recovering` | `boolean` | não | Passado ao `buildContext` |
| `recoverySnapshot` | `ConversationMessage[]` | não | Snapshot para recuperação |

**Respostas:**

1. `action === "clear-session"` → `200` `{ ok, agentId, cleared }`
2. Erros de validação → `400` `{ error }`
3. Party mode/sair → `200` JSON com `sideEffect`
4. Modelo ACP → `200` SSE (`text/event-stream`)
5. Modelo CLI → `200` SSE (`text/event-stream`)

**Eventos SSE:**

- `type: "status"` — modelo selecionado
- `type: "thinking"` — raciocínio parcial
- `type: "chunk"` — texto do assistente
- `type: "tool_call"` — `subtype`, `callId`, `tool`, `summary`
- `type: "done"` — `agentName`, `fullText`, `timestamp`, tokens, `sideEffect`
- `type: "error"` — mensagem de erro

**Descrição:** Orquestra Cursor Agent CLI ou ACP, injeta memória/persona/contexto de sessão e trata comandos de workflow.

---

### `GET /api/agents/menus`

**Resposta:** `200` `{ menus }` ou `500` `{ error }`
**Descrição:** Retorna estruturas de menu definidas nas personas dos agentes.

---

### `GET /api/acp/models`

**Resposta:** `{ available, currentModel?, models: [{ id, name, description }], note? }`
**Descrição:** Expõe modelos configuráveis no ACP para a barra de modelos.

---

### `GET /api/bridge`

**Resposta:** `{ available: boolean, mode: "acp", protocol: "JSON-RPC 2.0 over stdio" }`
**Descrição:** Verifica se o processo ACP está vivo.

---

### `GET /api/config`

**Resposta:** `200` `{ config: BmadConfig }`
**Descrição:** Lê `bmad/_cfg/config.yaml` parseado.

---

### `GET /api/memory`

**Query:**

| Parâmetro | Valores | Descrição |
|-----------|---------|-----------|
| `action` | `conversations` / `memory` | Operação |
| `agentId` | `string` opcional | Filtra por agente |

**Respostas:**

- `action=conversations` + `agentId`: `{ agentId, messages }`
- `action=conversations` sem `agentId`: `{ conversations }`
- `action=memory` + `agentId`: `{ agentId, memory }`

**Descrição:** Leitura de histórico em disco e memory bank.

---

### `POST /api/memory`

**Corpo (JSON) — discriminado por `action`:**

| `action` | Campos | Resposta |
|----------|--------|----------|
| `save-conversation` | `agentId`, `messages[]`, `modelId?` | `200` `{ ok }` |
| `save-conversations` | `conversations`, `modelId?` | `200` `{ ok }` |
| `append-memory` | `agentId`, `section`, `text` (1–10k chars) | `200` `{ ok }` |
| `init-project` | `projectName?` (default `"4AITEAM-X"`) | `200` `{ ok }` |

**Descrição:** Persistência de conversas e anexos na memory bank.

---

### `GET /api/memory/checkpoint`

**Query:** `agentId` (obrigatório)
**Resposta:** `200` `{ checkpoint: Checkpoint | null }`
**Descrição:** Recupera checkpoint recente (< 7 dias).

---

### `POST /api/memory/checkpoint`

**Corpo:** `{ agentId, messages[], chatId?, modelId? }` — máx. 500 mensagens
**Resposta:** `200` `{ ok }`
**Descrição:** Persiste snapshot de conversa para recuperação.

---

### `POST /api/memory/compact`

**Restrição:** apenas localhost
**Resposta:** `200` `CompactionResult`
**Descrição:** Executa pipeline de compactação do vault e conversas.

---

### `POST /api/memory/migrate`

**Restrição:** apenas localhost
**Resposta:** `200` `{ migrated[], skipped[] }`
**Descrição:** Migra `.memory/*.md` legados para o vault estruturado.

---

### `GET /api/memory/search`

**Query:** `q` (termo), `agentId?`, `category?`, `limit?` (default 10, máx. 100)
**Resposta:** `200` `{ results: SearchResult[] }`
**Descrição:** Busca no índice MiniSearch do vault.

---

### `GET /api/memory/vault`

**Query:** sem `agentId` → lista agentes; com `agentId` + `counts=true` → contagens; com `category` → entradas
**Resposta:** `{ agents }` ou `{ counts }` ou `{ entries }`
**Descrição:** API de leitura do vault.

---

### `POST /api/memory/vault`

**Corpo:** `{ agentId, category, content, tags? }`
**Resposta:** `200` `{ entry }`
**Descrição:** Cria entrada no vault.

---

### `PUT /api/memory/vault`

**Corpo:** `{ agentId, category, id, content }`
**Resposta:** `200` `{ ok }`
**Descrição:** Atualiza entrada do vault.

---

### `DELETE /api/memory/vault`

**Corpo:** `{ agentId, category, id }`
**Resposta:** `200` `{ ok }`
**Descrição:** Remove entrada do vault.

---

### `GET /api/session`

**Resposta:** `200` `{ session: SessionState }`
**Descrição:** Estado atual de workflow persistido em `docs/session-state.json`.

---

### `POST /api/session`

**Corpo:**

- `{ action: "clear" }` → limpa sessão
- `{ activeWorkflow, workflowLabel?, participants[], location?, startedBy? }` → ativa workflow

**Descrição:** Define ou limpa o estado de sessão colaborativa.

---

### `GET /api/session/stream`

**Resposta:** `200` SSE
- Comentário inicial `: connected`
- Eventos: JSON de `SessionState`
- Heartbeat a cada 15s

**Descrição:** Push do estado de sessão para o frontend.

---

### `GET /api/sprint`

**Resposta:** `200` `{ sprint: SprintStatus }`
**Descrição:** Lê progresso do sprint em YAML.

---

### `POST /api/sprint`

**Corpo:** `{ storyKey, status }`
**Status permitidos:** `backlog`, `drafted`, `ready-for-dev`, `in-progress`, `review`, `done`, `contexted`, `optional`, `completed`
**Descrição:** Atualiza status de uma história.

---

### `POST /api/terminal/execute`

**Restrição:** apenas localhost
**Corpo:** `{ command, cwd? }` — máx. 4096 caracteres
**Resposta:** SSE com eventos `stdout`, `stderr`, `error`, `exit`
**Descrição:** Executa comando no shell do SO com streaming.

---

### `GET /api/version/check`

**Resposta:** `200` `{ current, latest, hasUpdate, cachedAt, error? }`
**Descrição:** Compara versão local (`package.json`) com a mais recente no npm registry (`aiteam-x`). Cache server-side de 30 minutos, timeout de 5s. Retorna `hasUpdate: true` se `latest > current` via comparação semver.

---

### `GET /api/workflows`

**Resposta:** `200` `{ workflows }`
**Descrição:** Workflows disponíveis para atribuição no dashboard.

---

## Observações de Segurança

- Rotas **localhost only** confiam em cabeçalhos `x-forwarded-for` e `x-real-ip`.
- Não há tokens, cookies de sessão nem API keys nos handlers.
- Fluxos SSE usam `Cache-Control: no-cache`, `Connection: keep-alive` e `X-Accel-Buffering: no`.
