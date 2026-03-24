# Inventário de Componentes React e Padrões de Estado — AITeam-X

Documento gerado por varredura exhaustiva do diretório `components/` e dos módulos de estado em `lib/`.

---

## Tabela de Inventário

| Nome | Categoria | LOC (aprox.) | Descrição |
|------|-----------|--------------|-----------|
| `MainContent` | Chat | 1005 | Orquestra seleção, envio ao agente (SSE), memória, bolhas e gaveta de chat |
| `AgentsProvider` | Utility | 33 | Provedor React que expõe o estado do dashboard via contexto |
| `Layout` | Layout | 52 | Casca visual: tema, filtros, modelo, barras e modais globais |
| `Sidebar` | Navigation | 186 | Lista de agentes por módulo BMAD, busca e colapso |
| `TopBar` | Layout | 210 | Cabeçalho: marca, versão, menu Ajuda (setup/docs/bug), áudio, cofre de memória, tema, relógio e banner de atualização |
| `BottomBar` | Status | 136 | Avatares filtrados e barra de progresso do sprint |
| `ModelBar` | Navigation | 485 | Barra de modelo LLM/ACP, filtros de status e módulo |
| `FilterContext` | Utility | 72 | Contexto de filtros (status/módulo) e `filteredAgents` |
| `ChatDrawer` | Chat | 276 | Painel lateral de conversa com agente, redimensionável |
| `CommandPopup` | Chat | 117 | Popup de comando para um ou vários agentes |
| `SpeechBubbleOverlay` | Chat | 298 | Bolhas flutuantes ancoradas ao DOM do agente |
| `SpeechBubble` | Chat | 31 | Bolha simples de texto |
| `MessageRenderer` | Chat | 174 | Quebra mensagens em Markdown, terminal, thinking e tool calls |
| `MarkdownRenderer` | Chat | 125 | Subconjunto de Markdown para HTML |
| `ThinkingBlock` | Chat | 36 | Bloco colapsável para reasoning |
| `ToolCallIndicator` | Chat | 52 | Indicador visual de tool call |
| `TerminalBlock` | Utility | 162 | Execução de blocos de código via `/api/terminal/execute` |
| `CopyButton` | Utility | 37 | Copiar texto para clipboard |
| `ViewToggle` | Navigation | 20 | Alterna 2D ↔ 3D |
| `ConferenceRoom` | Rooms | 100 | Sala de conferência 2D com workflow ativo |
| `JarvisOffice` | Rooms | 122 | Escritório 2D com easter eggs |
| `Kitchen` | Rooms | 109 | Cozinha 2D com interações temáticas |
| `WorkspaceGrid` | Rooms | 42 | Grade de células para agentes em workspace |
| `WorkspaceCell` | Rooms | 97 | Célula de mesa com avatar, stats e sinergia |
| `WorkspaceProps` | Rooms | 209 | SVGs decorativos por agentId na mesa |
| `Scene3D` | 3D Scene | 151 | Canvas R3F: ambiente, personagens, luzes e controles |
| `OfficeEnvironment` | 3D Scene | 321 | Geometria e texturas procedurais do escritório 3D |
| `AgentCharacter` | 3D Scene | 271 | Personagem 3D por agente com billboard e animações |
| `ModelLoader` | 3D Scene | 211 | Carrega OBJ/MTL Kenney com cache de texturas |
| `DayNightLight` | 3D Scene | 44 | Luzes 3D que seguem ciclo dia/noite |
| `PixelAvatar` | Agent Display | 139 | Avatar pixel art (imagem por tema ou SVG fallback) |
| `ThinkingBubble` | Agent Display | 47 | Bolha de "pensando" sobre avatares 2D |
| `AgentListItem` | Agent Display | 60 | Linha de lista compacta com módulo e status |
| `AgentDetail` | Agent Display | 110 | Modal de detalhe do agente |
| `AgentContextMenu` | Agent Display | 110 | Menu contextual posicionado |
| `SprintPanel` | Status | 118 | Painel de histórias/epics com avanço de status |
| `WorkflowPanel` | Status | 77 | Lista de workflows BMAD com filtro |
| `QuestLog` | Status | 166 | Painel "quest" com atividade por agente |
| `EventToast` | Status | 52 | Pilha de toasts com auto-dismiss |
| `RoomTransition` | Status | 74 | Animações de transição entre salas |
| `MemoryVault` | Memory | 259 | Modal CRUD e busca no vault |
| `EasterEggs` | Easter Eggs | 210 | Konami, persistência de ovos e sons |
| `StarfieldCanvas` | Easter Eggs | 162 | Fundo animado em canvas |
| `DayNightCycle` | Utility | 30 | Atualiza `data-time` conforme hora local |
| `ThemeProvider` | Utility | 42 | Contexto de tema visual |
| `ThemePicker` | Navigation | 90 | Seletor de tema com popover |

### Hooks

| Nome | Arquivo | Descrição |
|------|---------|-----------|
| `useVersionCheck` | `hooks/useVersionCheck.ts` | Verifica `/api/version/check` no boot, `visibilitychange` e a cada 30min. Gerencia dismiss via `localStorage` por versão |

**Total:** ~44 componentes + 1 hook | ~6.400 LOC (componentes) | ~21.000 LOC (projeto completo)

---

## Padrões de Gerenciamento de Estado

### Contextos React

| Contexto | Definido em | Expõe |
|----------|------------|-------|
| `DashboardContext` | `AgentsProvider.tsx` | `agents`, `workflows`, `sprint`, `config`, `session`, `loading`, `error`, ações |
| `FilterContext` | `FilterContext.tsx` | `statusFilter`, `moduleFilter`, `filteredAgents`, setters |
| `ModelContext` | `ModelBar.tsx` | `modelId`, `setModelId` |
| `ThemeContext` | `ThemeProvider.tsx` | `theme`, `setTheme` |
| `EggContext` | `Layout.tsx` | Função `(eggId) => void` |

### Polling e SSE

- **Polling 8s:** `useDashboard` faz `fetchAll` a cada 8 segundos — `GET /api/agents`, `/api/workflows`, `/api/sprint`, `/api/config` em paralelo.
- **SSE:** `EventSource("/api/session/stream")` para atualizações de sessão em tempo real.
- **Reconexão SSE:** em `onerror`, reconecta após 3s.

### Persistência no Cliente

| Mecanismo | Chave | Componente | Dado |
|-----------|-------|------------|------|
| `localStorage` | `aiteam-view-mode` | MainContent | Modo 2D/3D |
| `localStorage` | `aiteam-sidebar-collapsed` | Sidebar | Estado de colapso |
| `localStorage` | `aiteam-model` | ModelBar | Modelo selecionado |
| `localStorage` | `aiteam-eggs-found` | EasterEggs | Ovos encontrados |
| `localStorage` | `aiteam-chat-drawer-width` | ChatDrawer | Largura do painel |
| `localStorage` | `aiteam-dismissed-version` | useVersionCheck | Versão dispensada pelo usuário |
| `sessionStorage` | `aiteam-input-history-{agentId}` | ChatDrawer | Histórico de input |

### Auto-save e Checkpoints

- **Auto-save conversas (30s):** `MainContent` envia `POST /api/memory` com conversas "sujas".
- **`sendBeacon` no `beforeunload`:** garante salvamento ao fechar a aba.
- **Checkpoints (30s):** para bolhas abertas, `POST /api/memory/checkpoint`.
- **Compactação (10min):** `POST /api/memory/compact` automático.

---

## Hierarquia de Componentes

### Shell da Aplicação

```text
AgentsProvider
└── Layout
    └── ThemeProvider
        └── LayoutInner [EggContext.Provider]
            └── ModelProvider [ModelContext]
                └── FilterProvider [FilterContext]
                    ├── DayNightCycle
                    ├── StarfieldCanvas (condicional)
                    ├── TopBar
                    ├── ModelBar
                    ├── BottomBar
                    ├── <main> → MainContent
                    ├── EggPopup
                    └── MemoryVault
```

### Árvore Interna de MainContent

```text
MainContent
├── Sidebar
├── [viewMode === "2d"]
│   ├── ConferenceRoom
│   ├── JarvisOffice
│   └── Kitchen
├── [viewMode === "3d"]
│   └── Scene3D
│       ├── DayNightLight
│       ├── OfficeEnvironment
│       └── AgentCharacter × N
├── WorkspaceGrid
│   └── WorkspaceCell × N
│       ├── PixelAvatar
│       └── WorkspaceProps
├── CommandPopup
├── SpeechBubbleOverlay
├── ChatDrawer
├── AgentContextMenu
├── EventToast
├── RoomTransition
└── QuestLog
```

### Pipeline de Renderização de Mensagens

```text
MessageRenderer
├── MarkdownRenderer
├── TerminalBlock
├── ThinkingBlock
└── ToolCallIndicator
```
