# Changelog

All notable changes to AITEAM-X are documented in this file.

Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/)
Versioning: [Semantic Versioning](https://semver.org/)

---

## [Unreleased]

---

## [0.8.0] — 2026-03-18

### Added
- Rebranding: AITEAM to **AITEAM-X Beta** — removed BMAD version from topbar
- CHANGELOG.md with full project history
- `lib/version.ts` as single source of truth for app version

### Fixed
- Character textures (Kenney atlas): added `RepeatWrapping` to handle negative UV coordinates — John (character-b) now renders correctly
- Texture disappearing on 2D↔3D toggle: `contextVersion` counter forces material re-creation after Canvas remount
- Floor/wall textures blank on first 3D render: switched from `useState+useEffect` to `useMemo` in OfficeEnvironment
- Workspace cubicles (Paige, Bob, John): opened 3 entry gaps in front wall, reduced column dividers to cubicle backs only, row divider reduced to outer corners

---

## [0.7.0] — 2026-03-17

### Added
- ChatDrawer: slide-in panel replaces CommandPopup — persistent chat history, user/agent message differentiation
- Sidebar rework: agents grouped by module (CORE/BMM/BMGD/BMB) with collapsible headers, search/filter by name
- Workspace zone: 6 individual cubicle desks for remote agents (previously invisible in 3D)
- 180ms fade transition on 2D↔3D view toggle
- Permanent name labels + module-colored rings on 3D agents (UX#1)

---

## [0.6.0] — 2026-03-15

### Added
- 3D Kenney environment with 2D/3D toggle (Canvas + React Three Fiber)
- Office layout: 3 zones (conference / office / kitchen) with textured floors and external walls
- AgentCharacter: billboard orientation, idle pulse, thinking particles, hover tooltip, status dot
- DayNightLight: PCFShadowMap cycle controlled via `data-time` attribute
- Scene3D: OrbitControls, camera lerp focus-on-click
- Furniture materials: procedural canvas textures (wood / metal / carpet) via PBR MeshStandardMaterial
- Wall decorations: potted plants, bookcases, floor lamps

---

## [0.5.0] — 2026-02-28

### Added
- Agent filter system: status dropdown (All / Working) and module dropdown (CORE / BMM / BMGD / BMB) in ModelBar

---

## [0.4.0] — 2026-02-20

### Added
- Memory Vault: full vault system with CRUD, BM25 search (minisearch), 5 categories
- Memory Vault UI: dashboard component with inline edit, category filter, vault button in TopBar
- Memory API routes: `/api/memory/vault`, `/api/memory/search`, `/api/memory/checkpoint`, `/api/memory/migrate`
- Memory subsystems: `lib/memory/vault`, `lib/memory/search`, `lib/memory/session`, `lib/memory/inject`, `lib/memory/migrate`
- Session lifecycle: checkpoint on close, auto-save every 30s, `beforeunload` beacon
- Memory injection into agent command pipeline (context profiles)

---

## [0.3.0] — 2026-02-10

### Added
- Game systems: easter eggs, sound effects (Web Audio API), quest log, day/night cycle, event toasts, room transitions
- Model selection bar: choose Cursor agent model per session (stored in localStorage)
- Party mode: multi-agent context injection — broadcast messages to all conference agents
- Multi-agent dispatch: select multiple agents via Ctrl+click

---

## [0.2.0] — 2026-02-03

### Added
- Agent conversation system with SSE streaming via Cursor Agent CLI
- Persistent memory: per-agent `.memory/{id}.md` injected on new sessions
- Agent stats: message count, last active, response time tracking
- Resizable chat window (drag handle)
- Text selection preserved during streaming

---

## [0.1.0] — 2026-01-28

### Added
- Initial AITEAM dashboard: pixel-art interface (VT323 font, CSS custom properties)
- Real-time agent visualization: 14 BMAD agents with status, module, and location
- Agent locations: conference, office, kitchen (2D pixel view)
- SSE session stream: live status updates from filesystem polling
- BMAD config parsing: `agent-manifest.csv`, `config.yaml`, `.mdc` persona files

---

[Unreleased]: https://github.com/inosx/aiteam-x/compare/v0.8.0...HEAD
[0.8.0]: https://github.com/inosx/aiteam-x/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/inosx/aiteam-x/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/inosx/aiteam-x/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/inosx/aiteam-x/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/inosx/aiteam-x/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/inosx/aiteam-x/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/inosx/aiteam-x/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/inosx/aiteam-x/releases/tag/v0.1.0
