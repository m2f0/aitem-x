# Changelog

## [0.11.0] - 2026-03-22

### New Features

#### Visual Theme System
- Three distinct visual themes: **Pixel Bots** (default cyberpunk retro 8-bit), **Chibi** (JRPG/anime with golden frames and warm tones), and **Hybrid** (sci-fi HUD cockpit with glass panels and neon glow)
- Theme picker accessible from the top bar — choice persisted in `localStorage`
- Each theme radically transforms: colors, fonts, borders, shadows, backgrounds, avatar frames, panel styles, sidebar design, and scrollbar appearance
- New component: `components/ThemeProvider.tsx`, `components/ThemePicker.tsx`
- Theme config: `lib/theme.ts`

#### Canvas Starfield (Hybrid Theme)
- Real-time animated starfield rendered via HTML5 Canvas with 3D perspective projection
- 600 stars with depth-based parallax: near stars appear larger/brighter and move faster, far stars are small/dim and slow
- Stars fly from center outward simulating space travel with motion trails and glow effects
- Color variation: white, blue-white, and cyan for sci-fi atmosphere
- New component: `components/StarfieldCanvas.tsx`

#### Chibi Theme — JRPG Style
- Double golden borders on panels with inset shadows, radial gradient backgrounds
- Avatar circular gold frames with shimmer hover effect
- Sidebar styled as RPG inventory with rarity indicator bars
- Subtle starfield background with warm gold-tinted stars
- Google Fonts: Nunito (body) + Press Start 2P (headings)

#### Hybrid Theme — Sci-Fi HUD Cockpit
- Glass panels with `backdrop-filter: blur` and semi-transparent backgrounds
- Clip-path cut corners on room panels, hexagonal avatar frames with neon glow
- Animated scan line on top bar, target-lock pulse on seat hover
- HUD-style sidebar with dashed borders and uppercase labels
- Google Fonts: Inter (body) + Orbitron (headings)

#### Collapsible Sidebar
- Left sidebar can be collapsed/expanded via toggle button
- State persisted in `localStorage`

#### Image-based Avatars
- Chibi and Hybrid themes use image avatars cropped from spritesheets
- Avatars stored in `public/images/agents/{theme}/{agent-id}.png`
- `PixelAvatar` component dynamically switches between SVG (Pixel Bots) and images (Chibi/Hybrid) based on active theme

### Improvements

- **Chat drawer positioning**: Now positioned within `layout__body` below all top bars, never overlapping the UI chrome
- **Chat input history**: Arrow-up recall persisted per agent in `sessionStorage`, survives drawer open/close
- **Theme-aware chat drawer**: All hardcoded colors replaced with CSS variables for full theme compatibility
- **Semi-transparent panels**: All panels, bars, sidebar, and grids use `rgba` backgrounds with `backdrop-filter: blur` in Chibi and Hybrid themes, allowing background effects to show through
- **Unified logo**: `hybrid2.png` used across all themes at 150px width

### Bug Fixes

- Fixed theme picker popover hidden behind other elements (z-index and overflow fix)
- Fixed chat drawer overlapping top bar, model bar, and bottom bar
- Fixed page auto-scrolling when clicking agent to focus chat input
- Fixed chat input history (arrow up) not persisting between drawer sessions
- Fixed image avatars rendering with `image-rendering: pixelated` (now `auto` for Chibi/Hybrid)

---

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
