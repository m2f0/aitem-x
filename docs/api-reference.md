# Referencia da API - AITeam Team Overview

**Versao:** 2.1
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
8. [Sleep e Extracao LLM](#8-sleep-e-extracao-llm)
9. [Sessao](#9-sessao)
10. [Sprint](#10-sprint)
11. [Workflows](#11-workflows)
12. [Eventos SSE](#12-eventos-sse)
13. [Codigos de Erro](#13-codigos-de-erro)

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

## 8. Sleep e Extracao LLM

### `POST /api/memory/sleep`

Encerra uma sessao de chat. Salva o checkpoint final e enfileira a conversa para extracao de memorias via LLM. Chamado pelo frontend ao fechar a janela de chat (botao ×).

**Request Body:**

```json
{
  "agentId": "bmad-master",
  "chatId": "bd0aedae-4f41-4601-af15-fd89bd54c0e5",
  "messages": [
    { "role": "user", "text": "qual a arquitetura?" },
    { "role": "agent", "text": "A arquitetura segue..." }
  ]
}
```

**Validacao:** `agentId` deve corresponder ao padrao `^[\w\-]+$`.

**Response:** `200 OK`

```json
{
  "ok": true,
  "agentId": "bmad-master",
  "messagesCount": 2,
  "enqueued": true
}
```

**O que acontece apos o sleep:**
1. Checkpoint salvo em `.memory/conversations/`
2. Arquivo pending criado em `.memory/.vault/pending/{agentId}.json`
3. Quando `POST /api/memory/extract` for chamado, o LLM analisa a conversa e extrai decisoes, licoes, tarefas e um handoff
4. Entradas criadas no vault com tag `#llm-extracted` e badge 🤖 por 10 minutos (janela de veto)

### `POST /api/memory/extract`

Dispara manualmente a extracao de memorias via LLM para um agente especifico ou para todos os agentes com conversas pendentes.

**Request Body (agente especifico):**

```json
{ "agentId": "bmad-master" }
```

**Request Body (todos):**

```json
{ "all": true }
```

**Response (agente especifico):** `200 OK`

```json
{
  "agentId": "bmad-master",
  "extracted": {
    "decisions": 2,
    "lessons": 1,
    "handoffs": 1,
    "tasks": 3,
    "projects": 0
  },
  "skipped": false
}
```

**Response (todos):** `200 OK`

```json
{
  "results": [
    {
      "agentId": "bmad-master",
      "extracted": { "decisions": 2, "lessons": 1, "handoffs": 1, "tasks": 3, "projects": 0 },
      "skipped": false
    },
    {
      "agentId": "architect",
      "extracted": null,
      "skipped": true
    }
  ]
}
```

**Campos da response:**

| Campo | Descricao |
|-------|-----------|
| `extracted` | Contagem de entradas criadas por categoria. `null` se falhou ou sem pending. |
| `skipped` | `true` se nao havia arquivo pending para este agente |
| `error` | Presente apenas em caso de falha (ex: `"CLI timeout"`, `"Invalid JSON from CLI"`) |

**Comportamento em falha:**
- Timeout do CLI (30s): arquivo pending e preservado para retry manual
- JSON invalido do CLI: arquivo pending e removido para evitar loops

---

## 9. Sessao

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

## 10. Sprint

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

## 11. Workflows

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

## 12. Eventos SSE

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

## 13. Codigos de Erro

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
| Timeout do CLI (extract) | 30 segundos |
| Timeout de extracao LLM | 30 segundos (preserva pending em timeout) |
| Budget de contexto injetado | 2.000 tokens |
| Max itens extraidos por categoria | 3 (handoffs: 1) |
| Auto-save de conversas | A cada 30 segundos |
| Janela de veto de entradas LLM | 10 minutos |
| Porta do servidor | 3000 |
| Processos CLI simultaneos | Sem limite hard (recomendado < 5) |
