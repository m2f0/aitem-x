<p align="right">
  <a href="README.md">Portugues</a> | <strong>English</strong>
</p>

# AITeam Team Overview

**Pixel-art visual dashboard for orchestrating and monitoring BMAD agents in real time.**

[![npm version](https://img.shields.io/npm/v/aiteam-x?color=cb3837&logo=npm)](https://www.npmjs.com/package/aiteam-x)
[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61dafb?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript)](https://www.typescriptlang.org/)
[![BMAD Method](https://img.shields.io/badge/BMAD-Method-ff6b6b)](https://github.com/bmad-method)
[![License](https://img.shields.io/badge/License-MIT-green)](LICENSE)

```bash
npx aiteam-x@latest
```

---

## Overview

**AITeam Team Overview** is an interactive dashboard that turns AI agent management into a visual, intuitive experience. Inspired by *sim manager*-style simulation games, the panel displays BMAD agents as pixel-art characters in a virtual office, allowing you to:

- **Visualize** each agent's status and location in real time
- **Interact** directly with agents through integrated chat windows
- **Orchestrate** workflows such as Party Mode and brainstorming sessions
- **Monitor** usage metrics (messages, tokens in/out) per agent
- **Persist** context and memories between work sessions with LLM extraction

The project uses the **BMAD Method** as the agent framework, natively integrating with the **Cursor Agent CLI** and **Cursor ACP** (Agent Client Protocol) for bidirectional LLM communication.

---

## Screenshots

### Main Dashboard

![Main Dashboard](docs/screenshots/05-dashboard-clean.png)

*Virtual office with Jarvis Office, Kitchen, and individual workspaces. Bottom bar with avatars and sprint progress (14/14 — 100%).*

---

### Agent Chat Window

![Agent Chat](docs/screenshots/03-chat-window.png)

*Real-time conversation window with BMad Master. Each agent responds with text streaming and Markdown support.*

---

### Memory Vault

![Memory Vault](docs/screenshots/02-memory-vault.png)

*Per-agent memory management panel. Categories: decisions, lessons, tasks, projects, handoffs. Real-time BM25 search.*

---

### Agent Filters

![Filters](docs/screenshots/04-filters.png)

*Status filters (All / Working) and Module filters (BMGD / BMM / CORE) for segmented agent views.*

---

## Key Features

### Pixel Art Dashboard
- Shared rooms: **Jarvis Office**, **Kitchen** — with agent activity context
- Individual workspace grid per agent with module indicators (BMGD / BMM / CORE)
- Pixel-art avatars with real-time visual status
- Bottom bar with compact avatars and sprint timeline with granular per-story progress
- Day/night cycle and ambient effects

### Agent Interaction
- Agent selection (click) or multi-selection (Ctrl+click) for batch commands
- Resizable chat windows with real-time SSE streaming
- Animated "thinking" bubble during processing
- Full Markdown rendering in responses
- **Copy button**: appears on hover over agent responses for one-click copy
- **Context menu**: right-click on any agent to see agent-specific MDC commands
- Stop button to cancel ongoing processing
- Conversation history persisted across reloads
- Dynamic z-index system (bring-to-front on click)

### Model Selector & Filters
- **Model Bar**: LLM model selection applied to all agents
- **Cursor ACP**: dynamic submenu listing all models available in the user's Cursor account (Claude, GPT, Gemini, Grok, etc.)
- **Direct models**: Composer 2, Claude Opus/Sonnet, GPT-5.x, Gemini, Grok, Kimi
- **Status Filter**: All / Working — displays real-time counter (e.g. 14/14)
- **Module Filter**: BMGD / BMM / CORE — segments agents by area

### Cursor ACP (Agent Client Protocol)
- Direct communication with Cursor via JSON-RPC 2.0 over stdio (`agent acp`)
- Automatic discovery of available models via ACP session `configOptions`
- Per-session model switching via `session/set_config_option`
- Persistent ACP process with 30-min session TTL and automatic reconnection
- Error fallback with actionable messages for the user

### BMAD Orchestration
- Automatic detection of Party Mode and active workflows
- Agents dynamically move to rooms according to the workflow
- Session state persisted on disk and synchronized via SSE
- Per-agent message and token metrics

### Persistent Memory System (v2.1)
- **Memory Vault**: full visual panel with 5 categories (decisions, lessons, tasks, projects, handoffs)
- **Auto-extract via LLM**: when closing a session, the system analyzes the conversation and automatically extracts structured memories
- **Badge 🤖 llm**: automatically extracted entries are flagged for 10 minutes with veto option
- **BM25 Search**: relevance-based semantic search within each agent's vault
- **Context Injection**: relevant memories automatically injected when starting new sessions (2,000-token budget)
- **Auto-save**: conversations saved every 30s + save on unload via `sendBeacon`
- **Session Checkpoint**: history preserved even across unexpected restarts
- **Shared Memory**: `_project.md` injected into all agents as global context

### Portability & Installation (v1.0)
- **Dynamic Discovery**: automatically detects BMAD agents via CSV/YAML — no hardcoding
- **Cross-platform**: works on Windows, macOS, and Linux
- **Web Setup Wizard**: `/setup` in the browser — 3 animated phases: machine scan, review, step-by-step configuration
- **CLI Setup Wizard**: `npm run setup` — interactive terminal alternative (6 steps)
- **Health Gate**: if not configured, automatically redirects to `/setup`
- **Flexible Config**: local `aiteam.config.json` + `AITEAM_BMAD_ROOT` for external/CI instances

---

## Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | Next.js (App Router) | 15.x |
| UI | React | 19.x |
| Language | TypeScript | 5.x |
| Styling | CSS custom (pixel art design system) | — |
| Font | VT323 (Google Fonts) | — |
| Backend | Next.js API Routes + SSE | — |
| Search | MiniSearch (BM25) | — |
| Agents | Cursor Agent CLI + ACP | latest |
| Protocol | ACP (JSON-RPC 2.0 / stdio) | v1 |
| Parsing | yaml (npm) | 2.8.x |
| Agent Framework | BMAD Method | — |

---

## Quick Start

### Prerequisites

| Requirement | Required | Notes |
|-------------|----------|-------|
| Node.js >= 18 | Yes | `node --version` |
| BMAD Framework | Yes | See [Installation Guide](docs/installation-guide.md) |
| Cursor IDE | Yes | Generates the Cursor Agent CLI on first launch |
| Git | Yes | — |

> **Supported platforms:** Windows 10/11, macOS, Linux

### Installation

**Option 1 — One command (recommended):**

```bash
npx aiteam-x@latest
```

Creates the project in the current directory (must be empty). Or specify a folder name:

```bash
npx aiteam-x@latest my-project
```

The command downloads the template, installs dependencies, runs the setup wizard, and starts the server automatically.

**Option 2 — Manual installation:**

```bash
# 1. Clone the repository
git clone https://github.com/INOSX/AITeam.git
cd AITeam

# 2. Install dependencies
npm install

# 3. Run the setup wizard
npm run setup

# 4. Start the development server
npm run dev
```

The dashboard will be available at **http://localhost:3000**.

> If setup hasn't been completed, the system automatically redirects to `http://localhost:3000/setup` — an animated wizard that detects the environment, shows what's ready, and lets you configure everything through the browser.

> **CLI alternative:** `npm run setup` runs the interactive wizard in the terminal.

### Available Scripts

| Command | Description |
|---------|-------------|
| `npm run setup` | **Interactive setup wizard** (first install) |
| `npm run dev` | Start the development server (port 3000) |
| `npm run build` | Generate the production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run the linter (ESLint) |

### Utility Scripts

| Script | Description |
|--------|-------------|
| `node scripts/extract-memories.mjs --all` | Extract memories from historical conversations via LLM |
| `node scripts/extract-memories.mjs --agent bmad-master` | Extract memories for a specific agent |
| `node scripts/extract-memories.mjs --all --dry-run` | Simulate extraction without saving |
| `node scripts/import-conversations.mjs` | Import conversation history into the vault |

> All scripts require the server running at `localhost:3000`.

---

## Project Structure

```
AITeam/
├── app/                          # Next.js App Router
│   ├── api/                      # API Routes (backend)
│   │   ├── acp/
│   │   │   └── models/route.ts   # GET: available models via ACP
│   │   ├── agents/
│   │   │   ├── route.ts          # GET: list agents with status
│   │   │   ├── command/route.ts  # POST: send command via SSE (CLI or ACP)
│   │   │   └── menus/route.ts    # GET: agent context menus
│   │   ├── bridge/route.ts       # GET: ACP health check
│   │   ├── config/route.ts       # GET: BMAD configuration
│   │   ├── memory/
│   │   │   ├── route.ts          # GET/POST: memory and conversations (legacy)
│   │   │   ├── vault/route.ts    # GET/POST/PUT/DELETE: structured vault
│   │   │   ├── search/route.ts   # GET: BM25 search
│   │   │   ├── checkpoint/route.ts # POST: session checkpoint
│   │   │   ├── sleep/route.ts    # POST: end session + queue LLM extraction
│   │   │   └── extract/route.ts  # POST: manual LLM extraction trigger
│   │   ├── session/
│   │   │   ├── route.ts          # GET/POST: active session
│   │   │   └── stream/route.ts   # GET: SSE for session changes
│   │   ├── sprint/route.ts       # GET/POST: sprint status
│   │   └── workflows/route.ts    # GET: available workflows
│   ├── actions/
│   │   └── setup-save.ts         # Server Action: saves aiteam.config.json
│   ├── setup/
│   │   ├── page.tsx              # Setup page (health gate + Server Component)
│   │   └── SetupWizard.tsx       # Animated 3-phase wizard (Client Component)
│   ├── globals.css               # Pixel art design system (800+ lines)
│   ├── layout.tsx                # Root layout (VT323, pt-BR)
│   ├── error.tsx                 # Error boundary
│   └── page.tsx                  # Main page (health gate)
│
├── components/                   # React Components
│   ├── rooms/                    # Virtual office rooms
│   │   ├── ConferenceRoom.tsx
│   │   ├── JarvisOffice.tsx
│   │   └── Kitchen.tsx
│   ├── AgentContextMenu.tsx      # Per-agent context menu
│   ├── AgentsProvider.tsx        # Global Context Provider
│   ├── CommandPopup.tsx          # Multi-agent popup
│   ├── CopyButton.tsx            # Copy button for responses
│   ├── FilterContext.tsx         # Filter context (status + module)
│   ├── Layout.tsx                # Shell (TopBar + ModelBar + BottomBar)
│   ├── MainContent.tsx           # Main orchestrator (~500 lines)
│   ├── MarkdownRenderer.tsx      # Custom Markdown renderer
│   ├── MemoryVault.tsx           # Memory Vault dashboard (modal)
│   ├── ModelBar.tsx              # Model selection bar and filters
│   ├── PixelAvatar.tsx           # Pixel art SVG avatar
│   ├── SpeechBubbleOverlay.tsx   # Chat overlay system
│   ├── ThinkingBubble.tsx        # Animated thinking indicator
│   ├── WorkspaceCell.tsx         # Individual workspace cell
│   └── WorkspaceGrid.tsx         # Workspace grid
│
├── lib/                          # Business logic and utilities
│   ├── acp-client.ts             # ACP client (JSON-RPC 2.0 over stdio)
│   ├── acp-manager.ts            # ACP session manager
│   ├── aiteam-config.ts          # Config loader (env var > file > defaults)
│   ├── health.ts                 # Health check: BMAD, Cursor CLI, config
│   ├── setup-discovery.ts        # Extended discovery for the web wizard
│   ├── bmad/                     # BMAD Integration
│   │   ├── discovery.ts          # Dynamic BMAD scanner + Cursor CLI detection
│   │   ├── agent-mapping.ts      # BmadAgent -> Agent mapping
│   │   ├── chat-sessions.ts      # Chat session persistence
│   │   ├── parse-agents.ts       # agent-manifest.csv parser
│   │   ├── parse-config.ts       # config.yaml parser
│   │   ├── parse-persona.ts      # Persona (.mdc) parser
│   │   ├── parse-session.ts      # Session state + SSE
│   │   ├── parse-sprint.ts       # sprint-status.yaml parser
│   │   └── parse-workflows.ts    # Workflows parser
│   ├── memory/                   # Memory system v2
│   │   ├── extract.ts            # LLM extraction engine
│   │   ├── inject.ts             # Context injection (BM25 + budget)
│   │   ├── session.ts            # Session lifecycle (sleep/recover)
│   │   ├── types.ts              # Memory system types
│   │   └── vault.ts              # Structured vault CRUD
│   ├── model-config.ts           # Available LLM model options
│   └── types.ts                  # Global TypeScript types
│
├── .memory/                      # Memory Bank (persistent, gitignored)
│   ├── _project.md               # Global context — injected into all agents
│   ├── {agent-id}.md             # Individual memory bank per agent
│   ├── conversations/            # Conversation history (JSON)
│   └── .vault/                   # Structured vault and extraction queue
│
├── docs/                         # Project documentation
│   ├── screenshots/              # UI screenshots
│   ├── installation-guide.md     # Full installation guide
│   ├── architecture.md           # System architecture
│   ├── api-reference.md          # Complete API reference
│   ├── developer-guide.md        # Developer guide
│   ├── user-guide.md             # End-user guide
│   ├── memory-system.md          # Memory system technical architecture
│   ├── memory-system-guide.md    # Memory system functional guide
│   ├── agent-catalog.md          # Complete BMAD agent catalog
│   └── sprint-status.yaml        # Current sprint status
│
├── scripts/                      # Utility scripts
│   ├── setup.mjs                 # Interactive setup wizard (6 steps)
│   ├── extract-memories.mjs      # Batch LLM extraction
│   └── import-conversations.mjs  # History import into vault
│
├── aiteam.config.example.json    # Configuration example (reference)
├── .cursor/                      # Cursor IDE rules and skills
│   └── rules/bmad/               # BMAD rules (.mdc): agents and workflows
│
├── package.json
├── tsconfig.json
├── next.config.ts
└── .gitignore
```

---

## Documentation

| Document | Level | Description |
|----------|-------|-------------|
| [Installation Guide](docs/installation-guide.md) | Beginner | Step-by-step installation, setup wizard, troubleshooting |
| [Architecture](docs/architecture.md) | Technical/Architectural | Diagrams, data flows, design decisions |
| [API Reference](docs/api-reference.md) | Technical | Endpoints, parameters, request/response examples |
| [Developer Guide](docs/developer-guide.md) | Developer | Setup, conventions, how to contribute |
| [User Guide](docs/user-guide.md) | End User | How to use the dashboard, interact with agents, Memory Vault |
| [Memory System (technical)](docs/memory-system.md) | Technical/Conceptual | Layered architecture of the memory system |
| [Memory Guide (functional)](docs/memory-system-guide.md) | End User | How to use the Memory Vault, case studies, best practices |
| [Agent Catalog](docs/agent-catalog.md) | Reference | All agents, specialties, and how to work with each one |

---

## BMAD Agents

The system automatically discovers agents from `bmad/_cfg/agent-manifest.csv`. The default installation includes 14 agents:

| Persona | Role | Module |
|---------|------|--------|
| **BMad Master** | Main orchestrator, knowledge custodian | core |
| **BMad Builder** | BMAD module, agent, and workflow creation | core |
| **Mary** | Business Analyst — research and business requirements | bmm |
| **John** | Product Manager — PRD, epics, product management | bmm |
| **Winston** | Architect — system architecture and tech spec | bmm |
| **Sally** | UX Designer — experience and interface design | bmm |
| **Bob** | Scrum Master — sprint planning and code review | bmm |
| **Amelia** | Developer — story and feature implementation | bmm |
| **Murat** | Test Architect — testing strategy and design | bmm |
| **Paige** | Tech Writer — technical documentation and knowledge | bmm |
| **Cloud Dragonborn** | Game Architect — game architecture and systems | bmgd |
| **Samus Shepard** | Game Designer — GDD, narrative, and game design | bmgd |
| **Link Freeman** | Game Developer — game implementation | bmgd |
| **Max** | Game Scrum Master — agile management for game dev | bmgd |

> See the [Agent Catalog](docs/agent-catalog.md) for details on each agent's specialties and commands.

---

## Configuration

AITEAM-X uses a local `aiteam.config.json` file (gitignored) generated by `npm run setup`. For advanced configuration, create a `.env.local`:

```env
# Alternate path to the BMAD installation
# Useful for: BMAD in another directory, CI/CD, multiple projects
AITEAM_BMAD_ROOT=/path/to/your/bmad-project

# Overrides the memory directory (useful for testing)
MEMORY_DIR_OVERRIDE=/custom/path/.memory
```

**Configuration priority for `bmadRoot`:**
```
AITEAM_BMAD_ROOT (env var)  >  aiteam.config.json  >  "./" (default)
```

See the [Installation Guide](docs/installation-guide.md) for all configuration scenarios.

---

## Contributing

1. Create a branch from `develop`
2. Make your changes following project conventions
3. Ensure `npm run lint` and `npm run build` pass
4. Open a Pull Request to `develop`

See the [Developer Guide](docs/developer-guide.md) for details.

---

## License

This project is distributed under the MIT License. See [LICENSE](LICENSE) for details.

---

## Author

**Mario Mayerle (MaMFLux)** — [INOSX](https://inosx.com)

---

*Built with the BMAD Method — where AI agents work as a team.*
