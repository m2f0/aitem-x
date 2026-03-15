# Sistema de Memoria Persistente - AITeam Team Overview

**Versao:** 1.0  
**Data:** 2026-03-15  
**Inspiracao:** [clawVault](https://github.com/Versatly/clawvault)  
**Status:** Implementado

---

## 1. Visao Geral

O sistema de memoria resolve o problema de "morte de contexto" (*context death*) que ocorre quando agentes de IA perdem todo o conhecimento acumulado entre sessoes. Inspirado no [clawVault](https://clawvault.dev), o sistema implementa memoria persistente em tres camadas complementares.

### O Problema

Sem memoria persistente, a cada nova sessao:
- Agentes esquecem decisoes tomadas anteriormente
- Preferencias do usuario precisam ser repetidas
- Contexto do projeto e reiniciado do zero
- Sessoes de chat com o Cursor CLI sao perdidas no restart do servidor

### A Solucao

```
┌─────────────────────────────────────────────┐
│           Camada 3: Injecao de Contexto     │
│  Memory Bank injetado automaticamente       │
│  no prompt inicial de novas sessoes          │
├─────────────────────────────────────────────┤
│           Camada 2: Memory Bank             │
│  Arquivos Markdown por agente               │
│  Memorias estruturadas e curadas            │
├─────────────────────────────────────────────┤
│           Camada 1: Persistencia            │
│  Chat sessions + conversas em disco         │
│  Sobrevivem restart do servidor             │
└─────────────────────────────────────────────┘
```

---

## 2. Camada 1: Persistencia de Sessoes

### Chat Sessions (`docs/chat-sessions.json`)

Mapeia cada agente ao seu `chatId` do Cursor CLI, permitindo retomar a sessao com `--resume`.

```json
{
  "bmad-master": "chat_abc123",
  "architect": "chat_def456"
}
```

**Antes (volatil):**
```typescript
// Map em memoria - perdido no restart
const chatSessions = new Map<string, string>();
```

**Depois (persistente):**
```typescript
// Lido/escrito em docs/chat-sessions.json
function getChatId(agentId: string): string | null {
  return load()[agentId] ?? null;
}
```

**Impacto:** Apos um restart do servidor Next.js, os agentes retomam exatamente de onde pararam, mantendo todo o contexto acumulado na sessao do Cursor CLI.

### Historico de Conversas (`.memory/conversations/`)

Armazena cada conversa em arquivos JSON timestamped:

```
.memory/conversations/
├── bmad-master_2026-03-15T20-30-00-000Z.json
├── architect_2026-03-15T21-00-00-000Z.json
└── pm_2026-03-15T21-15-00-000Z.json
```

**Formato:**
```json
{
  "agentId": "bmad-master",
  "savedAt": "2026-03-15T20:30:00.000Z",
  "messages": [
    { "role": "user", "text": "ative o party mode" },
    { "role": "agent", "text": "Party Mode ativado! Todos os agentes foram convocados..." }
  ]
}
```

**Mecanismos de persistencia:**

| Mecanismo | Trigger | Metodo |
|-----------|---------|--------|
| Auto-save periodico | A cada 30 segundos | `setInterval` + `fetch POST` |
| Save on unload | Fechar aba/navegador | `navigator.sendBeacon` |
| Save on demand | Via API | `POST /api/memory` |

**Restauracao:** Ao carregar a pagina, `MainContent.tsx` faz `fetch("/api/memory?action=conversations")` e restaura o mapa de conversas.

---

## 3. Camada 2: Memory Bank

### Estrutura de Diretorios

```
.memory/
├── _project.md              # Memorias globais do projeto
├── bmad-master.md            # Memorias do BMad Master
├── architect.md              # Memorias do Architect
├── pm.md                     # Memorias do PM
├── dev.md                    # Memorias do Developer
└── conversations/            # Historico de conversas (Camada 1)
```

### Arquivo de Projeto (`_project.md`)

Contem conhecimento compartilhado entre todos os agentes:

```markdown
# Project Memory: AITeam

## Stack & Architecture
- Framework: Next.js (App Router) + TypeScript
- UI: Pixel art dashboard com VT323 font
- Agents: BMAD Method framework
- Backend: Cursor Agent CLI para interacao com agentes

## Decisoes Tecnicas
- [2026-03-15] SSE ao inves de WebSocket para streaming
- [2026-03-14] Polling de 8s para dados de status

## Preferencias do Usuario
- Nome: Mario (MaMFLux)
- Idioma: Portugues
- Prefere respostas em portugues

## Notas Importantes
- Porta 3000 e obrigatoria
- Cursor Agent CLI deve estar instalado
```

### Arquivo por Agente (`{agent-id}.md`)

Contem memorias especificas do papel e contexto do agente:

```markdown
# Memory Bank: architect

## Decisoes Tecnicas
- [2026-03-15] Arquitetura monolitica modular com Next.js
- [2026-03-15] File system como banco de dados

## Contexto de Projeto
- Responsavel pela definicao de arquitetura do AITeam
- Tech spec criado para Epic 1

## Notas de Sessao
- Ultima sessao: Revisao da arquitetura de memoria
```

### API de Memoria

```typescript
// Carregar memoria (projeto + agente)
loadMemoryBank(agentId: string): string | null

// Adicionar entrada
appendMemory(agentId: string, section: string, entry: MemoryEntry): void

// Tipos
interface MemoryEntry {
  date: string;   // "2026-03-15"
  text: string;   // Conteudo da memoria
}
```

---

## 4. Camada 3: Injecao Automatica de Contexto

Quando um agente inicia uma **nova sessao de chat** (sem `chatId` existente), o sistema injeta automaticamente:

1. **Persona do agente** (conteudo do arquivo `.mdc`)
2. **Memory Bank** (projeto + agente-especifico)
3. **Mensagem do usuario**

### Fluxo de Injecao

```
Nova sessao detectada (chatId == null)
    │
    ├── createChatSession() → chatId
    │
    ├── getAgentMdcContent(agentId)
    │   └── .cursor/rules/bmad/{modulo}/agents/{agente}.mdc
    │
    ├── loadMemoryBank(agentId)
    │   ├── .memory/_project.md
    │   └── .memory/{agentId}.md
    │
    ▼
Prompt composto:
┌──────────────────────────────────┐
│ [Persona .mdc]                   │
│                                  │
│ ---                              │
│ Memory Bank (persistent):        │
│ [Projeto + Agente memorias]      │
│                                  │
│ ---                              │
│ User message:                    │
│ [Comando do usuario]             │
└──────────────────────────────────┘
    │
    ▼
Cursor CLI --resume <chatId> -- <prompt>
```

### Resultado

O agente recebe, na primeira mensagem de uma nova sessao:
- Sua identidade e papel completo (`.mdc`)
- Conhecimento acumulado do projeto (decisoes, stack, preferencias)
- Conhecimento especifico de sessoes anteriores
- A mensagem do usuario

Nas mensagens subsequentes (mesmo `chatId`), apenas a mensagem do usuario e enviada, pois o Cursor CLI mantem o contexto da sessao.

---

## 5. Comparacao com clawVault

| Aspecto | clawVault | AITeam Memory |
|---------|-----------|---------------|
| **Storage** | Markdown + YAML frontmatter | Markdown simples |
| **Escopo** | Generico (por projeto) | Por agente + projeto |
| **Categorias** | decisions, preferences, people, projects, lessons, commitments, handoffs, facts, feelings | Decisoes Tecnicas, Contexto, Preferencias, Notas |
| **Busca** | Semantica (BM25 + embeddings + reranking) | Texto completo (injecao direta) |
| **Knowledge Graph** | Wiki-links + graph-index.json | Nao implementado (futuro) |
| **Session Continuity** | Checkpoints + wake command | Chat sessions persistidas |
| **CLI** | `clawvault remember`, `recall`, `sleep`, `wake` | API REST (`/api/memory`) |
| **Observational Memory** | Automatico (ledger + observations) | Manual (append-memory) |
| **Context Profiles** | 4 presets (default, planning, incident, handoff) | Unico (projeto + agente) |
| **Git Integration** | Nativo (vault = repo) | Parcial (.memory/*.md versionavel) |
| **Dependencias** | TypeScript + qmd (embeddings) | Zero (filesystem puro) |

### O que podemos adotar do clawVault no futuro

1. **Busca semantica** - Integrar embeddings para recall por significado
2. **Categorias expandidas** - Adicionar `lessons`, `commitments`, `handoffs`
3. **Observational Memory** - Extrair automaticamente fatos das conversas
4. **Knowledge Graph** - Wiki-links entre memorias de diferentes agentes
5. **Context Profiles** - Ajustar quais memorias injetar baseado no tipo de tarefa
6. **Session checkpoints** - Salvar snapshots antes de reiniciar

---

## 6. Gitignore e Versionamento

### O que versionar

| Arquivo/Pasta | Versionar? | Razao |
|---------------|-----------|-------|
| `.memory/_project.md` | Sim | Conhecimento curado do projeto |
| `.memory/{agent}.md` | Sim | Memorias valiosas por agente |
| `.memory/conversations/` | Nao | Volume grande, dados transientes |
| `docs/chat-sessions.json` | Nao | IDs de sessao volateis |

### `.gitignore` relevante

```gitignore
docs/chat-sessions.json
.memory/conversations/
```

---

## 7. Diagrama de Fluxo Completo

```
┌─────────────────────────────────────────────────────────────┐
│                        BROWSER                               │
│                                                              │
│  Page Load                                                   │
│  ├── fetch /api/memory?action=conversations                  │
│  │   └── Restaura historico de todas as conversas            │
│  └── POST /api/memory {action: init-project}                 │
│      └── Garante que _project.md existe                      │
│                                                              │
│  Durante uso                                                 │
│  ├── setInterval(30s) → POST save-conversations              │
│  └── beforeunload → sendBeacon save-conversations            │
│                                                              │
│  sendToAgent(agentId, command)                               │
│  └── fetch /api/agents/command (SSE)                         │
│                                                              │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────┼──────────────────────────────────┐
│                     NEXT.JS SERVER                           │
│                                                              │
│  POST /api/agents/command                                    │
│  ├── getChatId(agentId) ← docs/chat-sessions.json           │
│  │                                                           │
│  ├── [chatId null] → Nova sessao                             │
│  │   ├── createChatSession() → chatId                        │
│  │   ├── setChatId(agentId, chatId) → salva em disco         │
│  │   ├── getAgentMdcContent() ← .cursor/rules/bmad/         │
│  │   ├── loadMemoryBank() ← .memory/_project.md             │
│  │   │                    ← .memory/{agent}.md               │
│  │   └── Compose: persona + memory + user message            │
│  │                                                           │
│  ├── [chatId exists] → Sessao existente                      │
│  │   └── messageToSend = command (apenas)                    │
│  │                                                           │
│  └── spawn cursor-agent --resume <chatId> -- <message>       │
│      └── Stream response via SSE                             │
│                                                              │
│  GET/POST /api/memory                                        │
│  ├── loadAllConversations() ← .memory/conversations/*.json   │
│  ├── saveConversation() → .memory/conversations/             │
│  ├── loadMemoryBank() ← .memory/                             │
│  ├── appendMemory() → .memory/{agent}.md                     │
│  └── initProjectMemory() → .memory/_project.md               │
│                                                              │
└─────────────────────────────────────────────────────────────┘
                           │
┌──────────────────────────┼──────────────────────────────────┐
│                     FILE SYSTEM                              │
│                                                              │
│  docs/chat-sessions.json     # agentId → chatId             │
│  .memory/_project.md          # Memorias do projeto          │
│  .memory/{agent}.md           # Memorias por agente          │
│  .memory/conversations/       # Historico de conversas       │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 8. Evolucao Planejada

| Fase | Feature | Prioridade | Inspiracao |
|------|---------|-----------|------------|
| v1.1 | Extracao automatica de memorias das conversas | Alta | clawVault `observe` |
| v1.2 | Categorias expandidas (lessons, commitments) | Media | clawVault taxonomy |
| v1.3 | Busca semantica no memory bank | Media | clawVault qmd |
| v2.0 | Knowledge graph entre agentes | Baixa | clawVault wiki-links |
| v2.1 | Context profiles (planning, incident, handoff) | Baixa | clawVault profiles |
| v2.2 | Integracao com Obsidian | Baixa | clawVault sync |
