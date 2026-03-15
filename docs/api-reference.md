# Referencia da API - AITeam Team Overview

**Versao:** 1.0  
**Base URL:** `http://localhost:3000/api`  
**Protocolo:** HTTP/1.1 + SSE  

---

## Indice

1. [Agentes](#1-agentes)
2. [Comando de Agente](#2-comando-de-agente)
3. [Configuracao](#3-configuracao)
4. [Memoria](#4-memoria)
5. [Sessao](#5-sessao)
6. [Sprint](#6-sprint)
7. [Workflows](#7-workflows)
8. [Eventos SSE](#8-eventos-sse)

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
  "raw": { /* BmadAgent[] original */ },
  "sprint": { /* SprintStatus */ },
  "session": { /* SessionState */ }
}
```

**Campos de `status`:**

| Valor | Descricao |
|-------|-----------|
| `working` | Agente tem stories in-progress e workflows atribuidos |
| `idle` | Sem atividade atual |
| `offline` | Agente desconectado |
| `in-meeting` | Agente participa de uma sessao ativa (ex: Party Mode) |

**Campos de `location`:**

| Valor | Descricao |
|-------|-----------|
| `conference` | Sala de conferencia |
| `office` | Escritorio |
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
  "command": "ative o party mode"
}
```

| Campo | Tipo | Obrigatorio | Descricao |
|-------|------|-------------|-----------|
| `agentId` | string | Sim | ID do agente (ex: `bmad-master`, `architect`) |
| `command` | string | Sim* | Mensagem a enviar ao agente |
| `action` | string | Nao | Acao especial: `"clear-session"` limpa o chatId |

*Obrigatorio exceto quando `action` e fornecido.

**Response:** `200 OK` com `Content-Type: text/event-stream`

O stream emite eventos no formato SSE. Veja [Eventos SSE](#8-eventos-sse) para detalhes.

**Exemplo de fluxo SSE:**

```
data: {"type":"status","text":"Modelo: claude-sonnet-4-20250514"}

data: {"type":"thinking","text":"Preciso analisar o pedido..."}

data: {"type":"chunk","text":"Vou ativar o "}

data: {"type":"chunk","text":"Party Mode agora."}

data: {"type":"done","agentName":"BMad Master","fullText":"Vou ativar o Party Mode agora.","timestamp":"2026-03-15T20:30:00.000Z","tokensIn":1500,"tokensOut":200,"sideEffect":"party-mode-activated"}
```

**Side Effects detectados automaticamente:**

| Comando | Side Effect | Acao |
|---------|-------------|------|
| `party-mode`, `party mode`, `4` | `party-mode-activated` | Ativa sessao Party Mode com todos os agentes |
| `exit`, `5` | `session-cleared` | Limpa a sessao ativa |

**Clear Session (acao especial):**

```json
{
  "agentId": "bmad-master",
  "action": "clear-session"
}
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

## 4. Memoria

### `GET /api/memory`

Acessa o memory bank e conversas persistidas.

**Query Parameters:**

| Parametro | Valor | Descricao |
|-----------|-------|-----------|
| `action` | `conversations` | Lista todas as conversas salvas |
| `action` | `memory` | Carrega o memory bank de um agente |
| `agentId` | string | Obrigatorio quando `action=memory` |

**Exemplo - Listar conversas:**

```
GET /api/memory?action=conversations
```

```json
{
  "conversations": {
    "bmad-master": [
      { "role": "user", "text": "ative o party mode" },
      { "role": "agent", "text": "Party Mode ativado! Todos os agentes..." }
    ],
    "architect": [
      { "role": "user", "text": "qual a arquitetura?" },
      { "role": "agent", "text": "A arquitetura segue..." }
    ]
  }
}
```

**Exemplo - Conversa de um agente:**

```
GET /api/memory?action=conversations&agentId=bmad-master
```

```json
{
  "agentId": "bmad-master",
  "messages": [
    { "role": "user", "text": "ative o party mode" },
    { "role": "agent", "text": "Party Mode ativado!" }
  ]
}
```

**Exemplo - Memory bank:**

```
GET /api/memory?action=memory&agentId=architect
```

```json
{
  "agentId": "architect",
  "memory": "# Project Memory: AITeam\n\n## Stack & Architecture\n..."
}
```

### `POST /api/memory`

Salva conversas, memorias ou inicializa o projeto.

**Actions disponiveis:**

#### `save-conversation`

```json
{
  "action": "save-conversation",
  "agentId": "bmad-master",
  "messages": [
    { "role": "user", "text": "ative o party mode" },
    { "role": "agent", "text": "Party Mode ativado!" }
  ]
}
```

#### `save-conversations` (batch)

```json
{
  "action": "save-conversations",
  "conversations": {
    "bmad-master": [
      { "role": "user", "text": "ative o party mode" },
      { "role": "agent", "text": "Party Mode ativado!" }
    ],
    "architect": [
      { "role": "user", "text": "revise a arquitetura" },
      { "role": "agent", "text": "Analisei a arquitetura..." }
    ]
  }
}
```

#### `append-memory`

```json
{
  "action": "append-memory",
  "agentId": "architect",
  "section": "Decisoes Tecnicas",
  "text": "Decidimos usar SSE ao inves de WebSocket para streaming"
}
```

#### `init-project`

```json
{
  "action": "init-project",
  "projectName": "AITeam"
}
```

**Response para todos os POST:** `{ "ok": true }`

---

## 5. Sessao

### `GET /api/session`

Retorna o estado atual da sessao (workflow ativo).

**Response:** `200 OK`

```json
{
  "activeWorkflow": "party-mode",
  "workflowLabel": "Party Mode",
  "participants": ["bmad-master", "analyst", "pm", "architect", "dev", "sm"],
  "location": "conference",
  "startedAt": "2026-03-15T20:00:00.000Z",
  "startedBy": "bmad-master"
}
```

### `POST /api/session`

Atualiza o estado da sessao.

**Request Body:** Mesmo formato de `SessionState`.

### `GET /api/session/stream`

Abre um stream SSE que emite eventos sempre que a sessao muda.

**Response:** `200 OK` com `Content-Type: text/event-stream`

```
data: {"activeWorkflow":"party-mode","workflowLabel":"Party Mode","participants":["bmad-master","analyst"],"location":"conference","startedAt":"2026-03-15T20:00:00.000Z","startedBy":"bmad-master"}
```

---

## 6. Sprint

### `GET /api/sprint`

Retorna o status do sprint atual.

**Response:** `200 OK`

```json
{
  "generated": "2026-03-12",
  "project": "AITeam",
  "projectKey": "AITeam",
  "trackingSystem": "file-system",
  "storyLocation": "{project-root}/docs/stories",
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
{
  "storyId": "1-1-project-setup",
  "status": "done"
}
```

---

## 7. Workflows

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

## 8. Eventos SSE

### Formato

Todos os eventos SSE seguem o formato padrao:

```
data: {JSON}\n\n
```

### Tipos de Evento (Command Stream)

| Tipo | Campos | Descricao |
|------|--------|-----------|
| `thinking` | `text` | Texto de pensamento do LLM (delta) |
| `status` | `text` | Status do sistema (modelo carregado, etc.) |
| `chunk` | `text` | Fragmento da resposta (streaming) |
| `done` | `agentName`, `fullText`, `timestamp`, `tokensIn`, `tokensOut`, `sideEffect?` | Resposta completa |
| `error` | `text` | Erro no processamento |
| `log` | `text` | Log stderr do processo CLI |

### Tipos de Evento (Session Stream)

Cada evento emite o objeto `SessionState` completo.

---

## Codigos de Erro

| Status | Descricao |
|--------|-----------|
| `400` | Parametros invalidos (agentId ausente, action desconhecida) |
| `500` | Erro interno (falha ao ler arquivo, CLI crash) |

**Formato de erro:**

```json
{
  "error": "Descricao do erro"
}
```

---

## Limites e Restricoes

| Restricao | Valor |
|-----------|-------|
| Timeout do CLI | 5 minutos (300s) |
| Tamanho maximo de mensagem | Sem limite explicito (limitado pelo CLI) |
| Processos CLI simultaneos | Sem limite hard (recomendado < 5) |
| Auto-save de conversas | A cada 30 segundos |
| Porta do servidor | 3000 (fixo, com kill automatico de conflitos) |
