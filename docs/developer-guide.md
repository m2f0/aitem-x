# Guia do Desenvolvedor - AITeam Team Overview

**Versao:** 2.1
**Atualizado:** 2026-03-17
**Publico-alvo:** Desenvolvedores que contribuem com o projeto

---

## 1. Ambiente de Desenvolvimento

### Pre-requisitos

| Ferramenta | Versao Minima | Verificar |
|-----------|---------------|-----------|
| Node.js | 18.0+ | `node --version` |
| npm | 9.0+ | `npm --version` |
| Git | 2.0+ | `git --version` |
| Cursor IDE | Latest | Recomendado para BMAD |
| Cursor Agent CLI | Latest | Necessario para interacao com agentes |

### Setup Inicial

```bash
# 1. Clonar o repositorio
git clone https://github.com/INOSX/AITeam.git
cd AITeam

# 2. Checkout da branch de desenvolvimento
git checkout develop

# 3. Instalar dependencias
npm install

# 4. Iniciar o servidor de desenvolvimento
npm run dev
```

O servidor inicia em **http://localhost:3000**.

> **Importante:** O projeto requer a porta 3000. Se estiver ocupada, identifique e mate o processo antes de iniciar.

### Cursor Agent CLI

Em Windows, o CLI e encontrado automaticamente em:

```
%LOCALAPPDATA%\cursor-agent\versions\{latest}\
```

A funcao `resolveCursorAgent()` em `lib/bmad/cursor-agent.ts` resolve o path automaticamente. Se o CLI nao estiver instalado, o sistema falha ao tentar interagir com agentes.

### Variaveis de Ambiente

```env
# .env.local (opcional)

# Sobrescreve o diretorio de memoria — util para testes
MEMORY_DIR_OVERRIDE=/caminho/alternativo/.memory
```

---

## 2. Estrutura do Projeto

### Diretorios Principais

| Diretorio | Responsabilidade |
|-----------|-----------------|
| `app/` | Next.js App Router (paginas e API routes) |
| `app/api/` | Backend — endpoints REST e SSE |
| `components/` | Componentes React da interface |
| `components/rooms/` | Salas do escritorio virtual |
| `lib/` | Logica de negocio, tipos, hooks |
| `lib/bmad/` | Parsers, integracao com BMAD e Cursor Agent CLI |
| `lib/memory/` | Sistema de memoria v2 (vault, inject, extract, session) |
| `bmad/_cfg/` | Dados de configuracao BMAD (CSV, YAML) |
| `docs/` | Documentacao e estado do projeto |
| `scripts/` | Scripts utilitarios (extracao em lote, importacao) |
| `.memory/` | Memory bank persistente (gerado em runtime, gitignored) |
| `.cursor/rules/bmad/` | Regras BMAD para o Cursor IDE (.mdc) |

### Convencoes de Nomenclatura

| Tipo | Convencao | Exemplo |
|------|-----------|---------|
| Componentes React | PascalCase | `SpeechBubbleOverlay.tsx` |
| Hooks | camelCase com `use` prefix | `useAgents.ts` |
| Tipos | PascalCase em `types.ts` | `AgentStatus`, `VaultCategory` |
| API Routes | `route.ts` dentro da pasta da rota | `app/api/memory/vault/route.ts` |
| Parsers BMAD | `parse-{recurso}.ts` | `parse-agents.ts` |
| Classes CSS | kebab-case BEM-like | `.memory-vault__entry--active` |
| IDs de agente | kebab-case | `bmad-master`, `game-designer` |

---

## 3. Padrao de Componentes

### Componente Padrao

```typescript
"use client";

import { useState, useCallback } from "react";
import type { Agent } from "@/lib/types";

interface MyComponentProps {
  agents: Agent[];
  onAction: (agentId: string) => void;
}

export function MyComponent({ agents, onAction }: MyComponentProps) {
  const [state, setState] = useState<string>("");

  const handleClick = useCallback((id: string) => {
    onAction(id);
  }, [onAction]);

  return (
    <div className="my-component">
      {agents.map((a) => (
        <div key={a.id} onClick={() => handleClick(a.id)}>
          {a.displayName}
        </div>
      ))}
    </div>
  );
}
```

### Regras de Componentes

1. Sempre use `"use client"` para componentes interativos
2. Defina interfaces de props explicitamente
3. Use `useCallback` para handlers passados como props
4. Use `useRef` para valores que nao devem causar re-render
5. Evite `useEffect` desnecessarios — prefira derivar estado

### Hierarquia de Estado

```
AgentsProvider (Context)
├── agents, workflows, sprint, config, session
├── loading, error
└── updateSprint, activateWorkflow, clearWorkflow

MainContent (Local State)
├── selectedIds, popupAnchor
├── thinkingIds, streamingIds, thinkingTexts
├── agentResponses, conversations
├── agentStats
└── abortControllers (ref)
```

---

## 4. Sistema de Estilos

### Design System Pixel Art

Definido em `app/globals.css` (800+ linhas) usando variaveis CSS:

```css
:root {
  --bg-primary: #1a1a2e;
  --bg-secondary: #16213e;
  --bg-panel: #0f3460;
  --border-color: #e94560;
  --text-primary: #ffffff;
  --text-secondary: #a0a0a0;
  --accent-green: #00ff41;
  --accent-red: #ff0040;
  --accent-yellow: #ffdd00;
  --accent-blue: #00d4ff;
}
```

### Convencoes CSS

1. **Sem frameworks CSS** — tudo em `globals.css`
2. **Nomenclatura BEM-like**: `.componente__elemento--modificador`
3. **Bordas solidas** — sem `border-radius` (estetica pixel art)
4. **Fonte VT323** — carregada via `next/font/google`
5. **`image-rendering: pixelated`** para sprites e avatares

### Adicionando Estilos

Adicione novas classes ao final de `globals.css`, agrupadas por componente:

```css
/* === MY COMPONENT === */

.my-component {
  background: var(--bg-panel);
  border: 2px solid var(--border-color);
  padding: 8px;
  font-family: inherit;
}

.my-component__title {
  color: var(--text-primary);
  font-size: 14px;
  text-transform: uppercase;
}
```

---

## 5. API Routes

### Padrao de API Route

```typescript
import { NextRequest, NextResponse } from "next/server";

function validateAgentId(id: unknown): id is string {
  return typeof id === "string" && /^[\w\-]+$/.test(id);
}

export async function GET(req: NextRequest) {
  const agentId = req.nextUrl.searchParams.get("agentId");
  if (!validateAgentId(agentId)) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }
  try {
    const data = await loadFromFileSystem(agentId);
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
```

> **Seguranca:** Sempre valide `agentId` com o regex `^[\w\-]+$` antes de usar em paths do file system.

### SSE Streaming

```typescript
const stream = new ReadableStream({
  start(controller) {
    const encoder = new TextEncoder();
    controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
  },
  cancel() {
    // Cleanup (kill process, etc.)
  },
});

return new Response(stream, {
  headers: {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
  },
});
```

---

## 6. Sistema de Memoria

### Arquitetura

O sistema de memoria v2 esta em `lib/memory/`:

| Arquivo | Responsabilidade |
|---------|-----------------|
| `vault.ts` | CRUD de entradas estruturadas — `appendEntry`, `updateEntry`, `deleteEntry`, `getEntries` |
| `inject.ts` | Injecao de contexto — busca BM25, budget de tokens, montagem do prompt |
| `extract.ts` | Extracao LLM — `enqueuePending`, `processPending`, `parseExtractedJson` |
| `session.ts` | Ciclo de vida — `sleep()`, `recover()`, checkpoint |
| `types.ts` | `VaultCategory`, `VaultEntry`, `ConversationMessage` |

### Adicionando uma Entrada Programaticamente

```typescript
import { appendEntry } from "@/lib/memory/vault";

await appendEntry("bmad-master", "decisions", "Adotar SSE em vez de WebSocket #architecture");
```

### Enfileirando Extracao LLM

```typescript
import { enqueuePending } from "@/lib/memory/extract";

await enqueuePending("bmad-master", messages, chatId);
// Cria .memory/.vault/pending/bmad-master.json
// POST /api/memory/extract processa o arquivo pendente
```

### Injecao de Contexto

A funcao `injectContext()` em `inject.ts` e chamada automaticamente pelo endpoint de comando antes de spawnar o CLI. Ela:

1. Busca handoffs recentes (sempre inclui o ultimo)
2. Faz busca BM25 com o texto do comando do usuario
3. Inclui todas as tarefas abertas
4. Adiciona o contexto do `_project.md`
5. Trunca para o budget de 2.000 tokens respeitando a ordem de prioridade

### Persistencia de Conversas

O frontend salva conversas automaticamente:
- A cada 30 segundos via `setInterval`
- Ao fechar a pagina via `navigator.sendBeacon`
- Formato: `.memory/conversations/{agentId}_{chatId}.json`

O `sendBeacon` aponta para `POST /api/memory/checkpoint` que salva o snapshot da conversa em disco.

---

## 7. Integracao BMAD

### Cursor Agent CLI

O CLI e resolvido por `resolveCursorAgent()` em `lib/bmad/cursor-agent.ts`:

```typescript
import { resolveCursorAgent, getAgentEnv } from "@/lib/bmad/cursor-agent";

const agent = resolveCursorAgent(); // { node: string, index: string }
const env = getAgentEnv();          // ProcessEnv com variaveis necessarias
```

### Adicionando um Novo Agente

1. Adicione uma linha ao `bmad/_cfg/agent-manifest.csv`
2. Crie o arquivo de persona em `bmad/_cfg/agents/{id}.customize.yaml` (ou `.mdc` em `.cursor/rules/bmad/{modulo}/agents/`)
3. Atualize `AGENT_WORKFLOW_MAP` em `lib/bmad/agent-mapping.ts`
4. Atualize `AGENT_DEFAULT_LOCATIONS` no mesmo arquivo

### Adicionando um Novo Workflow

1. Crie o arquivo `.mdc` em `.cursor/rules/bmad/{modulo}/workflows/`
2. Associe o workflow ao agente em `AGENT_WORKFLOW_MAP`
3. Se necessario, adicione deteccao em `handleWorkflowCommand()` em `app/api/agents/command/route.ts`

### Parser Pipeline

```
agent-manifest.csv → parseAgentManifest() → BmadAgent[]
                                               │
sprint-status.yaml → parseSprintStatus()  → SprintStatus
                                               │
session-state.json → readSession()        → SessionState
                                               │
                                               ▼
                                   mapAgentsToStatus()
                                               │
                                               ▼
                                          Agent[] (API response)
```

---

## 8. Testes

### Executando Testes

```bash
# Todos os testes
npx vitest run

# Watch mode
npx vitest

# Com coverage
npx vitest run --coverage
```

### Escrevendo Testes

Os testes ficam em `lib/memory/__tests__/` seguindo a convencao `{modulo}.test.ts`.

**Padrao para testes que usam file system:**

```typescript
import { describe, it, expect, beforeEach, vi } from "vitest";

// CRITICO: reset de modulos garante que MEMORY_DIR_OVERRIDE seja relido em cada teste
beforeEach(() => {
  vi.resetModules();
});

describe("meu modulo", () => {
  it("deve fazer X", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "test-"));
    process.env.MEMORY_DIR_OVERRIDE = dir;

    const { minhaFuncao } = await import("@/lib/memory/meu-modulo");
    // ... teste ...

    await fs.rm(dir, { recursive: true, force: true });
    delete process.env.MEMORY_DIR_OVERRIDE;
  });
});
```

> **Importante:** Use sempre `MEMORY_DIR_OVERRIDE` com um diretorio temporario para isolar os testes do file system real. O `vi.resetModules()` no `beforeEach` garante que o modulo recarregue a variavel de ambiente a cada teste.

### Verificacao Rapida

```bash
npm run build  # Build sem erros de TypeScript
npm run lint   # ESLint sem erros
npx vitest run # Testes unitarios passando
```

---

## 9. Scripts Utilitarios

### `scripts/extract-memories.mjs`

Extrai memorias de conversas historicas via LLM.

```bash
# Processar todas as conversas pendentes
node scripts/extract-memories.mjs --all

# Processar um agente especifico
node scripts/extract-memories.mjs --agent bmad-master

# Simular sem salvar
node scripts/extract-memories.mjs --all --dry-run
```

Requer o servidor rodando em `localhost:3000`.

### `scripts/import-conversations.mjs`

Importa historico de conversas para o vault usando keyword matching (metodo legado).

```bash
node scripts/import-conversations.mjs
```

> Para conversas novas, prefira o `extract-memories.mjs` que usa LLM em vez de keyword matching.

---

## 10. Git Workflow

### Branches

| Branch | Proposito |
|--------|-----------|
| `main` | Producao estavel |
| `develop` | Integracao de features |
| `feature/*` | Desenvolvimento de funcionalidades |
| `fix/*` | Correcao de bugs |

### Fluxo de Trabalho

```bash
git checkout develop
git pull origin develop
git checkout -b feature/nome-da-feature
# ... desenvolver + testes ...
npm run lint && npm run build && npx vitest run
git add arquivo1 arquivo2  # Nunca git add . blindamente
git commit -m "feat: descricao curta"
git push -u origin feature/nome-da-feature
# Abrir PR para develop
```

### Mensagens de Commit

Formato: `tipo: descricao curta (max 72 chars)`

| Tipo | Uso |
|------|-----|
| `feat` | Nova funcionalidade |
| `fix` | Correcao de bug |
| `refactor` | Refatoracao sem mudanca funcional |
| `docs` | Alteracoes em documentacao |
| `test` | Adicao ou correcao de testes |
| `chore` | Manutencao, deps, config |

---

## 11. Troubleshooting

### Porta 3000 ocupada

```bash
# Windows
netstat -ano | findstr ":3000"
taskkill /PID <PID> /F
```

### Cursor Agent CLI nao encontrado

```bash
# Verificar pasta no Windows
dir %LOCALAPPDATA%\cursor-agent\versions\
```

Se a pasta estiver vazia, o Cursor Agent CLI nao esta instalado. Instale o Cursor IDE e abra um chat para gerar o CLI.

### Agente nao responde (timeout)

- Timeout padrao: 5 minutos para comandos, 30s para extracao LLM
- Verifique se o Cursor CLI esta autenticado: abra o Cursor IDE
- Verifique os logs no terminal onde o servidor roda (`npm run dev`)

### Conversas nao persistem

- Verifique se `.memory/conversations/` existe e tem permissao de escrita
- O auto-save ocorre a cada 30s — aguarde antes de recarregar
- Verifique se `docs/chat-sessions.json` esta sendo atualizado

### Extracao LLM nao acontece

- Verifique se ha arquivos em `.memory/.vault/pending/`
- Acione manualmente: `node scripts/extract-memories.mjs --agent {id}`
- Verifique os logs do servidor para erros de `processPending`

### Testes falhando com erros de file system

- Verifique se `MEMORY_DIR_OVERRIDE` esta sendo definido e limpo em cada teste
- Certifique-se de que `vi.resetModules()` esta no `beforeEach`, nao no `afterEach`
- Confirme que o diretorio temporario e criado antes do import dinamico do modulo

### Build falha

```bash
# Limpar cache
rm -rf .next node_modules
npm install
npm run build
```
