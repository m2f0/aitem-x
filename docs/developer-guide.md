# Guia do Desenvolvedor - AITeam Team Overview

**Versao:** 1.0  
**Data:** 2026-03-15  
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
| Cursor Agent CLI | Latest | `cursor-agent --version` |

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

> **Importante:** O projeto exige a porta 3000. Se estiver ocupada, o sistema tentara matar o processo existente automaticamente.

### Cursor Agent CLI

O CLI do Cursor Agent e usado para comunicacao com agentes. Em Windows, ele e encontrado automaticamente em:

```
%LOCALAPPDATA%\cursor-agent\versions\{latest}\
```

Se nao estiver instalado, instale via:

```bash
npm install -g @anthropic-ai/cursor-agent
```

---

## 2. Estrutura do Projeto

### Diretorios Principais

| Diretorio | Responsabilidade |
|-----------|-----------------|
| `app/` | Next.js App Router (paginas e API routes) |
| `app/api/` | Backend - endpoints REST e SSE |
| `components/` | Componentes React da interface |
| `components/rooms/` | Salas do escritorio virtual |
| `lib/` | Logica de negocio, tipos, hooks |
| `lib/bmad/` | Parsers e integracao com o framework BMAD |
| `bmad/_cfg/` | Dados de configuracao BMAD (CSV, YAML) |
| `docs/` | Documentacao e estado do projeto |
| `.memory/` | Memory bank persistente (gerado em runtime) |
| `.cursor/rules/bmad/` | Regras BMAD para o Cursor IDE |

### Convencoes de Nomenclatura

| Tipo | Convencao | Exemplo |
|------|-----------|---------|
| Componentes React | PascalCase | `SpeechBubbleOverlay.tsx` |
| Hooks | camelCase com `use` prefix | `useAgents.ts` |
| Tipos | PascalCase em `types.ts` | `AgentStatus`, `Location` |
| API Routes | `route.ts` dentro da pasta da rota | `app/api/agents/route.ts` |
| Parsers BMAD | `parse-{recurso}.ts` | `parse-agents.ts` |
| Classes CSS | kebab-case com BEM-like | `.speech-overlay__body` |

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
5. Evite `useEffect` desnecessarios - prefira derivar estado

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

O estilo e definido em `app/globals.css` usando variaveis CSS:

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

1. **Sem frameworks CSS** - tudo em `globals.css`
2. **Nomenclatura BEM-like**: `.componente__elemento--modificador`
3. **Bordas solidas** - sem `border-radius` (estetica pixel art)
4. **Fonte VT323** - carregada via `next/font/google`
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

export async function GET(req: NextRequest) {
  try {
    const data = loadFromFileSystem();
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
```

### SSE Streaming

Para respostas em streaming, use `ReadableStream`:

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

## 6. Integracao BMAD

### Adicionando um Novo Agente

1. Adicione uma linha ao `bmad/_cfg/agent-manifest.csv`
2. Crie o arquivo `.mdc` em `.cursor/rules/bmad/{modulo}/agents/`
3. Atualize `AGENT_WORKFLOW_MAP` em `lib/bmad/agent-mapping.ts`
4. Atualize `AGENT_DEFAULT_LOCATIONS` no mesmo arquivo

### Adicionando um Novo Workflow

1. Crie o arquivo `.mdc` em `.cursor/rules/bmad/{modulo}/workflows/`
2. Associe o workflow ao agente em `AGENT_WORKFLOW_MAP`
3. Se necessario, adicione deteccao em `handleWorkflowCommand()` no `route.ts`

### Parser Pipeline

```
agent-manifest.csv → parseAgentManifest() → BmadAgent[]
                                                 │
sprint-status.yaml → parseSprintStatus() → SprintStatus
                                                 │
session-state.json → readSession() → SessionState
                                                 │
                                                 ▼
                                   mapAgentsToStatus()
                                                 │
                                                 ▼
                                            Agent[] (API response)
```

---

## 7. Sistema de Memoria

### Adicionar uma Memoria Programaticamente

```typescript
import { appendMemory } from "@/lib/bmad/memory-bank";

appendMemory("architect", "Decisoes Tecnicas", {
  date: "2026-03-15",
  text: "Decidimos usar SSE ao inves de WebSocket",
});
```

### Carregar Memoria de um Agente

```typescript
import { loadMemoryBank } from "@/lib/bmad/memory-bank";

const memory = loadMemoryBank("architect");
// Retorna conteudo de _project.md + architect.md concatenados
```

### Persistencia de Conversas

O frontend salva conversas automaticamente:
- A cada 30 segundos via `setInterval`
- Ao fechar a pagina via `navigator.sendBeacon`
- Formato: `.memory/conversations/{agentId}_{timestamp}.json`

---

## 8. Testes

### Testes Manuais Prioritarios

1. **Carregamento da pagina** - todos os agentes aparecem nas salas corretas
2. **Filtros da sidebar** - ALL vs WORKING filtra corretamente
3. **Chat com agente** - click, digitar, enviar, receber streaming
4. **Party Mode** - ativar via comando, agentes movem para conference
5. **Persistencia** - recarregar pagina, conversas reaparecem
6. **Redimensionar** - arrastar handles das janelas de chat
7. **Multi-selecao** - Ctrl+click em multiplos agentes, enviar comando

### Verificacao Rapida

```bash
# Build sem erros
npm run build

# Lint sem erros
npm run lint
```

---

## 9. Git Workflow

### Branches

| Branch | Proposito |
|--------|-----------|
| `main` | Producao estavel |
| `develop` | Integracao de features |
| `feature/*` | Desenvolvimento de funcionalidades |
| `fix/*` | Correcao de bugs |

### Fluxo de Trabalho

```
1. git checkout develop
2. git pull origin develop
3. git checkout -b feature/nome-da-feature
4. ... desenvolver ...
5. npm run lint && npm run build
6. git add . && git commit -m "descricao"
7. git push -u origin feature/nome-da-feature
8. Abrir PR para develop
```

### Mensagens de Commit

Formato: `tipo: descricao curta`

| Tipo | Uso |
|------|-----|
| `feat` | Nova funcionalidade |
| `fix` | Correcao de bug |
| `refactor` | Refatoracao sem mudanca funcional |
| `docs` | Alteracoes em documentacao |
| `style` | Alteracoes visuais (CSS, layout) |
| `chore` | Tarefas de manutencao |

---

## 10. Troubleshooting

### Porta 3000 ocupada

```bash
# Windows
netstat -ano | findstr ":3000"
taskkill /PID <PID> /F

# Linux/Mac
lsof -ti:3000 | xargs kill -9
```

### Cursor Agent CLI nao encontrado

Verifique se o CLI esta instalado:

```bash
# Windows - verificar pasta
dir %LOCALAPPDATA%\cursor-agent\versions\
```

Se nao existir, instale o Cursor Agent CLI ou aponte manualmente em `route.ts`.

### Agente nao responde (timeout)

- Timeout padrao: 5 minutos
- Verifique se o Cursor CLI esta autenticado: `cursor-agent login`
- Verifique os logs no terminal onde o servidor roda

### Conversas nao persistem

- Verifique se `.memory/conversations/` existe e tem permissao de escrita
- Verifique se `docs/chat-sessions.json` esta sendo gravado
- O auto-save ocorre a cada 30s - espere antes de recarregar

### Build falha

```bash
# Limpar cache
rm -rf .next node_modules
npm install
npm run build
```
