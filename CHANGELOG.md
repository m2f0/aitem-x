# Changelog

## [0.10.0] - 2026-03-21

### New Features

#### Cursor ACP Integration (Agent Client Protocol)
- Integrated with Cursor's ACP protocol for direct AI communication via JSON-RPC over stdio
- Added **Cursor ACP** as a model option in the TopBar with a dynamic submenu listing all 26+ models available in the user's Cursor account
- Models are discovered automatically from the ACP session's `configOptions`
- Supports per-session model switching via `session/set_config_option`
- New files: `lib/acp-client.ts`, `lib/acp-manager.ts`, `app/api/acp/models/route.ts`

#### Copy Button on Agent Responses
- Added a copy-to-clipboard button that appears on hover over agent responses in both the chat drawer and speech bubble overlay
- New component: `components/CopyButton.tsx`

#### Agent Context Menu (Right-Click)
- Right-clicking on any agent now opens a custom context menu with agent-specific commands parsed from their `.mdc` persona files
- New components: `components/AgentContextMenu.tsx`
- New API: `app/api/agents/menus/route.ts`

### Improvements

- **Model selector submenu**: "Cursor ACP" entry expands into a submenu (portal-rendered) showing all available LLMs (Claude, GPT, Gemini, Grok, Kimi, Composer, etc.)
- **ACP session management**: Persistent ACP process with 30-min session TTL and automatic reconnection
- **sudo protection**: Added `checkNotRoot()` to `scripts/cli.mjs` and `scripts/setup.mjs` to prevent root-owned file creation
- **Dev build isolation**: `next.config.ts` uses `.next-dev` as `distDir` in development to avoid permission conflicts
- **Memory bank**: Updated checkpoint and session handling for improved reliability
- **Installer updated**: `components/` added to `ALWAYS_UPDATE_DIRS` so core UI propagates on upgrade; `next.config.ts` and `.gitignore` force-overwritten on merge

### Bug Fixes

- Fixed `EACCES` permission errors caused by previous `sudo` usage
- Fixed model ID validation rejecting dynamic ACP model IDs (e.g. `acp:claude-opus-4-6[...]`)
- Fixed ACP submenu not appearing on hover (CSS overflow clipping resolved via portal rendering)

### Removed

- Removed `extensions/aiteam-bridge/` VS Code extension (superseded by native ACP integration)
