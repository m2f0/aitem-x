# Referencia da API - AITeam Team Overview

**Versao:** 3.0
**Base URL:** `http://localhost:3000/api`
**Protocolo:** HTTP/1.1 + SSE

---

## Indice

1. [Agentes](#1-agentes)
2. [Comando de Agente](#2-comando-de-agente)
3. [Configuracao](#3-configuracao)
4. [Memoria — Legado](#4-memoria--legado)
5. [Memory Vault](#5-memory-vault)
6. [Busca de Memoria](#6-busca-de-memoria)
7. [Checkpoint de Sessao](#7-checkpoint-de-sessao)
8. [Compactacao de Memoria](#8-compactacao-de-memoria)
9. [Verificacao de Versao](#9-verificacao-de-versao)
10. [Sessao](#10-sessao)
11. [Sprint](#11-sprint)
12. [Workflows](#12-workflows)
13. [Eventos SSE](#13-eventos-sse)
14. [Codigos de Erro](#14-codigos-de-erro)

---

## 1. Agentes

### `GET /api/agents`

Lista todos os agentes BMAD com status calculado a partir do sprint, sessao e manifest.

**Response:** `200 OK`

```json
{
  "agents": [
    {
      "id": "bmad-master",
      "name": "BMAD MASTER",
      "displayName": "BMad Master",
      "status": "in-meeting",
      "progress": null,
      "location": "conference",
      "workspaceId": null,
      "avatar": "🧙",
      "module": "core",
      "role": "Orchestrator",
      "title": "BMad Master Executor",
      "assignedWorkflows": ["party-mode", "brainstorming"],
      "currentStory": null
    }
  ],
  "raw": {},
  "sprint": {},
  "session": {}
}
```

**Valores de `status`:**

| Valor | Descricao |
|-------|-----------|
| `working` | Agente tem stories in-progress |
| `idle` | Sem atividade atual |
| `offline` | Agente desconectado |
| `in-meeting` | Agente em sessao ativa (Party Mode) |

**Valores de `location`:**

| Valor | Descricao |
|-------|-----------|
| `conference` | Sala de conferencia |
| `office` | Escritorio (Jarvis Office) |
| `kitchen` | Cozinha |
| `workspace` | Workspace individual |

---

## 2. Comando de Agente

### `POST /api/agents/command`

Envia um comando para um agente e recebe a resposta via **Server-Sent Events (SSE)**.

**Request Body:**

```json
{
  "agentId": "bmad-master",
  "command": "ative o party mode",
  "model": "claude-sonnet-4-5"
}
```

| Campo | Tipo | Obrigatorio | Descricao |
|-------|------|-------------|-----------|
| `agentId` | string | Sim | ID do agente (kebab-case: `bmad-master`, `architect`) |
| `command` | string | Sim* | Mensagem a enviar ao agente |
| `model` | string | Nao | Override de modelo LLM para esta chamada |
| `action` | string | Nao | Acao especial: `"clear-session"` limpa o chatId |

*Obrigatorio exceto quando `action` e fornecido.

**Response:** `200 OK` com `Content-Type: text/event-stream`

**Exemplo de fluxo SSE:**

```
data: {"type":"status","text":"Modelo: claude-sonnet-4-5"}

data: {"type":"thinking","text":"Preciso analisar o pedido..."}

data: {"type":"chunk","text":"Vou ativar o "}

data: {"type":"chunk","text":"Party Mode agora."}

data: {"type":"done","agentName":"BMad Master","fullText":"Vou ativar o Party Mode agora.","timestamp":"2026-03-17T20:30:00.000Z","tokensIn":1500,"tokensOut":200,"sideEffect":"party-mode-activated"}
```

**Side Effects detectados automaticamente:**

| Padrao de Comando | Side Effect | Acao |
|------------------|-------------|------|
| `party-mode`, `party mode`, `4` | `party-mode-activated` | Ativa sessao Party Mode com todos os agentes |
| `exit`, `5` | `session-cleared` | Limpa a sessao ativa |

**Clear Session:**

```json
{ "agentId": "bmad-master", "action": "clear-session" }
```

Response: `{ "ok": true, "agentId": "bmad-master", "cleared": true }`

---

## 3. Configuracao

### `GET /api/config`

Retorna a configuracao BMAD do projeto.

**Response:** `200 OK`

```json
{
  "userName": "MaMFLux",
  "communicationLanguage": "pt-BR",
  "documentOutputLanguage": "pt-BR",
  "outputFolder": "docs",
  "projectName": "AITeam",
  "version": "1.0"
}
```

---

## 4. Memoria — Legado

> **Nota:** Estes endpoints sao da v1. Para o sistema de memoria estruturado, use os endpoints de [Memory Vault](#5-memory-vault).

### `GET /api/memory`

| Parametro | Valor | Descricao |
|-----------|-------|-----------|
| `action` | `conversations` | Lista todas as conversas salvas |
| `action` | `memory` | Carrega o memory bank de um agente |
| `agentId` | string | Obrigatorio quando `action=memory` |

### `POST /api/memory`

Actions: `save-conversation`, `save-conversations`, `append-memory`, `init-project`.

---

## 5. Memory Vault

O vault estruturado organiza memorias em categorias por agente com suporte a tags e busca BM25.

**Categorias validas:** `decisions` | `lessons` | `handoffs` | `tasks` | `projects`

### `GET /api/memory/vault`

Lista entradas do vault de um agente, opcionalmente filtradas por categoria.

**Query Parameters:**

| Parametro | Tipo | Obrigatorio | Descricao |
|-----------|------|-------------|-----------|
| `agentId` | string | Sim | ID do agente |
| `category` | string | Nao | Filtra por categoria |

**Exemplo:**

```
GET /api/memory/vault?agentId=bmad-master&category=decisions
```

**Response:** `200 OK`

```json
{
  "entries": [
    {
      "id": "abc123",
      "agentId": "bmad-master",
      "category": "decisions",
      "content": "Adotar SSE em vez de WebSockets — ambiente de deploy não suporta conexões bidirecionais persistentes. #architecture",
      "tags": ["architecture"],
      "createdAt": "2026-03-17T14:30:00.000Z",
      "updatedAt": "2026-03-17T14:30:00.000Z"
    }
  ]
}
```

### `POST /api/memory/vault`

Cria uma nova entrada no vault.

**Request Body:**

```json
{
  "agentId": "bmad-master",
  "category": "decisions",
  "content": "Adotar SSE em vez de WebSockets #architecture"
}
```

**Validacao:** `agentId` deve corresponder ao padrao `^[\w\-]+$`.

**Response:** `201 Created`

```json
{
  "entry": {
    "id": "abc123",
    "agentId": "bmad-master",
    "category": "decisions",
    "content": "Adotar SSE em vez de WebSockets #architecture",
    "tags": ["architecture"],
    "createdAt": "2026-03-17T14:30:00.000Z",
    "updatedAt": "2026-03-17T14:30:00.000Z"
  }
}
```

### `PUT /api/memory/vault`

Atualiza o conteudo de uma entrada existente.

**Request Body:**

```json
{
  "agentId": "bmad-master",
  "entryId": "abc123",
  "content": "Adotar SSE em vez de WebSockets — restrição do ambiente de deploy #architecture #sse"
}
```

**Response:** `200 OK` com a entrada atualizada.

### `DELETE /api/memory/vault`

Remove uma entrada do vault.

**Request Body:**

```json
{
  "agentId": "bmad-master",
  "entryId": "abc123"
}
```

**Response:** `200 OK` — `{ "ok": true }`

---

## 6. Busca de Memoria

### `GET /api/memory/search`

Busca por relevancia (BM25) nas memorias de um agente.

**Query Parameters:**

| Parametro | Tipo | Obrigatorio | Descricao |
|-----------|------|-------------|-----------|
| `agentId` | string | Sim | ID do agente |
| `q` | string | Sim | Texto da busca |
| `limit` | number | Nao | Maximo de resultados (padrao: 10) |

**Exemplo:**

```
GET /api/memory/search?agentId=bmad-master&q=streaming+SSE&limit=5
```

**Response:** `200 OK`

```json
{
  "results": [
    {
      "id": "abc123",
      "category": "decisions",
      "content": "Adotar SSE em vez de WebSockets #architecture",
      "score": 4.2,
      "tags": ["architecture"]
    }
  ]
}
```

---

## 7. Checkpoint de Sessao

### `POST /api/memory/checkpoint`

Salva um checkpoint da conversa atual. Chamado automaticamente pelo frontend a cada 30 segundos e ao fechar a pagina via `sendBeacon`.

**Request Body:**

```json
{
  "agentId": "bmad-master",
  "chatId": "bd0aedae-4f41-4601-af15-fd89bd54c0e5",
  "messages": [
    { "role": "user", "text": "ative o party mode" },
    { "role": "agent", "text": "Party Mode ativado!" }
  ]
}
```

**Response:** `200 OK` — `{ "ok": true, "path": ".memory/conversations/bmad-master_1710680400000.json" }`

---

## 8. Compactacao de Memoria

### `POST /api/memory/compact`

Executa a compactacao do sistema de memoria. **Restrito a localhost.** Chamado automaticamente pelo frontend a cada 10 minutos.

Etapas executadas em ordem:
1. Remove checkpoints expirados (>7 dias)
2. Extrai decisions/lessons de todas as conversas via heuristica (padroes PT/EN)
3. Recorta conversas com >20 mensagens (mantendo as ultimas 20)
4. Consolida categorias do vault com >30 entradas
5. Reconstroi o indice de busca MiniSearch
6. Remove arquivos legados (.bak, .md vazios)

**Response:** `200 OK`

```json
{
  "timestamp": "2026-03-24T16:03:56.217Z",
  "checkpointsCleaned": 0,
  "conversationsTrimmed": 13,
  "vaultEntriesMerged": 0,
  "indexRebuilt": true,
  "legacyFilesCleaned": 11
}
```

### `GET /api/memory/compact`

Retorna o resultado da ultima compactacao executada.

**Response:** `200 OK`

```json
{
  "lastCompaction": {
    "timestamp": "2026-03-24T16:03:56.217Z",
    "checkpointsCleaned": 0,
    "conversationsTrimmed": 13,
    "vaultEntriesMerged": 0,
    "indexRebuilt": true,
    "legacyFilesCleaned": 11
  }
}
```

---

## 9. Verificacao de Versao

### `GET /api/version/check`

Verifica se existe uma versao mais recente do AITeam-X no npm registry. Cache server-side de 30 minutos. Timeout de 5 segundos para o npm registry.

**Response:** `200 OK`

```json
{
  "current": "0.12.0",
  "latest": "0.13.0",
  "hasUpdate": true,
  "cachedAt": 1774368000000
}
```

| Campo | Tipo | Descricao |
|-------|------|-----------|
| `current` | string | Versao local (de `package.json`) |
| `latest` | string | Versao mais recente no npm |
| `hasUpdate` | boolean | `true` se `latest` > `current` (semver) |
| `cachedAt` | number | Timestamp da ultima consulta ao npm |
| `error` | string? | Presente se npm registry nao respondeu |

---

## 10. Sessao

### `GET /api/session`

Retorna o estado atual da sessao (workflow ativo).

**Response:** `200 OK`

```json
{
  "activeWorkflow": "party-mode",
  "workflowLabel": "Party Mode",
  "participants": ["bmad-master", "analyst", "pm", "architect", "dev", "sm"],
  "location": "conference",
  "startedAt": "2026-03-17T20:00:00.000Z",
  "startedBy": "bmad-master"
}
```

### `POST /api/session`

Atualiza o estado da sessao. Request body: mesmo formato de `SessionState`.

### `GET /api/session/stream`

Abre um stream SSE que emite o objeto `SessionState` completo sempre que a sessao muda. Usado pelo frontend para detectar ativacao/desativacao do Party Mode em tempo real.

```
data: {"activeWorkflow":"party-mode","workflowLabel":"Party Mode","participants":["bmad-master"],"location":"conference","startedAt":"2026-03-17T20:00:00.000Z","startedBy":"bmad-master"}
```

---

## 11. Sprint

### `GET /api/sprint`

Retorna o status do sprint atual.

**Response:** `200 OK`

```json
{
  "generated": "2026-03-12",
  "project": "AITeam",
  "developmentStatus": {
    "epic-1": "contexted",
    "1-1-project-setup-e-infraestrutura-base": "done",
    "epic-2": "contexted",
    "2-1-modelo-de-dados-e-tipos": "done"
  }
}
```

### `POST /api/sprint`

Atualiza o status de uma story.

```json
{ "storyId": "1-1-project-setup", "status": "done" }
```

---

## 12. Workflows

### `GET /api/workflows`

Lista todos os workflows BMAD disponiveis.

**Response:** `200 OK`

```json
{
  "workflows": [
    {
      "name": "party-mode",
      "description": "Reuniao de todos os agentes",
      "module": "core",
      "path": ".cursor/rules/bmad/core/workflows/party-mode.mdc",
      "standalone": true
    }
  ]
}
```

---

## 13. Eventos SSE

### Formato

Todos os eventos SSE seguem o formato padrao:

```
data: {JSON}\n\n
```

### Tipos de Evento (Command Stream — `/api/agents/command`)

| Tipo | Campos | Descricao |
|------|--------|-----------|
| `thinking` | `text` | Texto de pensamento do LLM (delta) |
| `status` | `text` | Status do sistema (modelo carregado, contexto injetado, etc.) |
| `chunk` | `text` | Fragmento da resposta (streaming real-time) |
| `done` | `agentName`, `fullText`, `timestamp`, `tokensIn`, `tokensOut`, `sideEffect?` | Resposta completa |
| `error` | `text` | Erro no processamento |
| `log` | `text` | Log stderr do processo CLI |

### Tipos de Evento (Session Stream — `/api/session/stream`)

Cada evento emite o objeto `SessionState` completo. Polling interval: 8 segundos.

---

## 14. Codigos de Erro

| Status | Descricao |
|--------|-----------|
| `400` | Parametros invalidos (agentId ausente ou fora do padrao, action desconhecida, JSON invalido) |
| `500` | Erro interno (falha ao ler arquivo, CLI crash, timeout) |

**Formato de erro:**

```json
{ "error": "Descricao do erro" }
```

---

## Limites e Restricoes

| Restricao | Valor |
|-----------|-------|
| Timeout do CLI (command) | 5 minutos (300s) |
| Budget de contexto injetado | 2.000 tokens |
| Auto-save de conversas | A cada 30 segundos |
| Checkpoints de sessao | A cada 30 segundos |
| Compactacao automatica | A cada 10 minutos |
| Cache de versao npm | 30 minutos |
| Timeout npm registry | 5 segundos |
| TTL de checkpoints | 7 dias |
| Max msgs por conversa (compactacao) | 20 (excedente e recortado) |
| Max entradas vault por categoria | 30 (excedente e consolidado) |
| Porta do servidor | 3000 |
| Processos CLI simultaneos | Sem limite hard (recomendado < 5) |
