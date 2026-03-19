# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Start dev server at http://localhost:3000
npm run build     # Production build
npm run lint      # ESLint check
npm run start     # Start production server
npm run setup     # Interactive setup wizard (first install / reconfigure)
```

No automated test suite exists. Validate changes via `npm run lint` and `npm run build`.

## Architecture Overview

**AITeam Team Overview** is a pixel-art dashboard for orchestrating BMAD framework agents. Built as a Next.js 15 monolith (App Router) with React 19 + TypeScript. No Tailwind — all styling is in `app/globals.css` (800+ lines) using CSS custom properties and the VT323 pixel font.

### Layer Breakdown

**Frontend**: Single-page app. `AgentsProvider` (context) wraps everything and exposes `useDashboardContext()`. `MainContent` is the primary orchestrator (~500 lines) responsible for agent selection, chat windows, and SSE streaming.

**Backend**: Next.js API Routes acting as BFF. All routes live in `app/api/`. Two communication patterns:
- **REST/JSON** for agents list, config, memory, sprint, session, workflows
- **SSE (ReadableStream)** for streaming agent responses (`/api/agents/command`) and session changes (`/api/session/stream`)

**Config Layer** (`lib/aiteam-config.ts`): Typed config loader with three-priority resolution:
1. `AITEAM_BMAD_ROOT` env var (overrides bmadRoot only)
2. `aiteam.config.json` at project root (gitignored, created by `npm run setup`)
3. Hardcoded defaults (`bmadRoot: "./"`)

**Data Layer** (`lib/bmad/`): Parsers that read BMAD configuration dynamically from the file system:
- `lib/bmad/discovery.ts` → `discoverBmad(root)` → scans `bmad/_cfg/manifest.yaml` + `agent-manifest.csv`
- `bmad/_cfg/agent-manifest.csv` → `parse-agents.ts` → `BmadAgent[]`
- `bmad/_cfg/config.yaml` → `parse-config.ts` → `BmadConfig`
- `.cursor/rules/bmad/{module}/agents/{id}.mdc` → `parse-persona.ts` → persona + MDC content
- `docs/sprint-status.yaml` → `parse-sprint.ts` → `SprintStatus`
- `docs/session-state.json` → `parse-session.ts` → `SessionState`

`lib/bmad/agent-mapping.ts` combines all sources into the final `Agent[]` the frontend consumes. Agent locations come from `loadConfig().locations` (per-module, not per-agent).

**Health Layer** (`lib/health.ts`): `checkHealth()` runs on every root route request. Returns `setupComplete: false` → `app/page.tsx` redirects to `/setup`.

### Agent Communication Flow

When a user sends a message to an agent:
1. `MainContent.sendToAgent()` calls `streamCommandToAgent()` which POSTs to `/api/agents/command`
2. The route resolves the Cursor Agent CLI via `discoverBmad()` — cross-platform (Windows: `%LOCALAPPDATA%\cursor-agent`, macOS/Linux: `~/.cursor-agent`)
3. It looks up or creates a chat session ID and loads the agent's `.mdc` persona + memory bank
4. Spawns `cursor-agent` CLI with `--resume <chatId> --output-format stream-json --stream-partial-output --trust`
5. Streams JSON events back as SSE: `thinking` → `status` → `chunk*` → `done` | `error`

**Cursor Agent CLI is required** — the app will not function without it installed locally.

### Persistence (File System as DB)

- `aiteam.config.json` — AITEAM-X config (bmadRoot, locations, projectName, user, language, setupComplete). Gitignored.
- `.memory/_project.md` — shared project context injected into every new agent session
- `.memory/{agent-id}.md` — per-agent memory bank
- `.memory/conversations/*.json` — conversation history (gitignored)
- `docs/chat-sessions.json` — maps `agentId` → Cursor CLI `chatId`
- `docs/session-state.json` — active workflow/party mode state
- `docs/sprint-status.yaml` — sprint progress (read by `/api/sprint`)

### State Management

| State | Location | Persistence |
|-------|----------|-------------|
| `agents[]`, `session`, `sprint`, `config` | `AgentsProvider` context via `useDashboard()` | 8s polling + SSE |
| `conversations`, `agentResponses`, `agentStats` | `MainContent` local state | Auto-save 30s + `sendBeacon` |
| Selected model | `ModelBar` + `localStorage` | `aiteam-model` key |

### Key Types (`lib/types.ts`)

```typescript
AgentStatus = "working" | "idle" | "offline" | "in-meeting"
Location = "conference" | "office" | "kitchen" | "workspace"
BmadModule = "core" | "bmb" | "bmgd" | "bmm"
```

### Naming Conventions

- React components: `PascalCase.tsx`
- Hooks: `camelCase` with `use` prefix
- API parsers: `parse-{entity}.ts`
- BMAD agent IDs: kebab-case (`bmad-master`, `game-designer`, etc.)

### BMAD Modules

Agents belong to one of four modules: `core` (bmad-master), `bmm` (standard dev team), `bmb` (builder), `bmgd` (game dev). Agent definitions are `.mdc` files under `.cursor/rules/bmad/{module}/agents/`. Agents are discovered dynamically — no hardcoded IDs.

### Module Location Defaults

```
core  → conference
bmm   → office
bmgd  → kitchen
bmb   → workspace
```

Overridable per-module in `aiteam.config.json → locations`.
