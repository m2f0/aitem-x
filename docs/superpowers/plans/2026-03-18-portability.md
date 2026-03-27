# 4AITEAM-X Portability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow 4AITEAM-X to be installed in any new machine or project that already has BMAD agents running, by auto-discovering the BMAD installation, adapting to the project's agents and configuration, and guiding the user through setup when needed.

**Architecture:** Config-first hybrid — `aiteam.config.json` stores 4AITEAM-X-specific presentation config (locations, project metadata, BMAD root path); BMAD files remain the authoritative source for agent data. `AITEAM_BMAD_ROOT` env var overrides the BMAD root path. Dynamic discovery replaces all hardcoded paths and agent maps.

**Tech Stack:** Node.js `readline/promises` (setup CLI in plain JS), Next.js App Router server components (health gate + setup page), TypeScript (`lib/aiteam-config.ts`, `lib/bmad/discovery.ts`, `lib/health.ts`). `yaml` package already in project.

**Spec:** `docs/superpowers/specs/2026-03-18-portability-design.md`

---

## File Map

### New Files
| File | Purpose |
|------|---------|
| `aiteam.config.example.json` | Committed example documenting full config structure |
| `lib/aiteam-config.ts` | Typed config loader (`AiteamConfig`, `loadConfig`, `saveConfig`) |
| `lib/bmad/discovery.ts` | Dynamic BMAD scanner (`discoverBmad`, `resolveAgentMdcPath`) |
| `lib/health.ts` | Startup health check (`checkHealth`, `HealthReport`) |
| `scripts/setup.mjs` | Interactive setup CLI (plain ESM JS, 6-step wizard) |
| `app/setup/page.tsx` | Guided setup page (server component, pixel-art theme) |

### Modified Files
| File | Change |
|------|--------|
| `.gitignore` | Add `aiteam.config.json` |
| `package.json` | Add `"setup": "node scripts/setup.mjs"` |
| `lib/bmad/parse-agents.ts` | Dynamic BMAD root from `loadConfig()` |
| `lib/bmad/parse-config.ts` | Dynamic BMAD root from `loadConfig()` |
| `lib/bmad/parse-persona.ts` | Replace `AGENT_FILE_MAP` + hardcoded roots with dynamic discovery |
| `lib/bmad/agent-mapping.ts` | Per-module location from `loadConfig().locations` |
| `app/api/agents/command/route.ts` | Replace `resolveCursorAgent()` with cross-platform `discoverBmad()` |
| `app/page.tsx` | Health check redirect to `/setup` if not configured |

---

## Task 1: Infrastructure — config example, .gitignore, package.json

**Files:**
- Create: `aiteam.config.example.json`
- Modify: `.gitignore`
- Modify: `package.json`

- [ ] **Step 1: Create `aiteam.config.example.json`**

```json
{
  "bmadRoot": "./",
  "locations": {
    "core":  "office",
    "bmm":   "conference",
    "bmgd":  "workspace",
    "bmb":   "workspace"
  },
  "projectName": "",
  "user": "",
  "language": "pt-br",
  "setupComplete": false
}
```

- [ ] **Step 2: Add `aiteam.config.json` to `.gitignore`**

Add at the end of `.gitignore`:
```
# 4AITEAM-X generated config
aiteam.config.json
```

- [ ] **Step 3: Add `setup` script to `package.json`**

In `package.json` `scripts` block, add:
```json
"setup": "node scripts/setup.mjs"
```

- [ ] **Step 4: Verify build still passes**

Run: `npm run build`
Expected: Build succeeds (no changes to TS files yet).

- [ ] **Step 5: Commit**

```bash
git add aiteam.config.example.json .gitignore package.json
git commit -m "chore: add portability infrastructure (config example, .gitignore, setup script entry)"
```

---

## Task 2: `lib/aiteam-config.ts` — Typed config loader

**Files:**
- Create: `lib/aiteam-config.ts`

- [ ] **Step 1: Create `lib/aiteam-config.ts`**

```ts
import fs from "fs";
import path from "path";

export type AiteamConfig = {
  bmadRoot: string;
  locations: Record<string, "conference" | "office" | "kitchen" | "workspace">;
  projectName: string;
  user: string;
  language: string;
  setupComplete: boolean;
};

const DEFAULT_LOCATIONS: AiteamConfig["locations"] = {
  core: "office",
  bmm: "conference",
  bmgd: "workspace",
  bmb: "workspace",
};

const DEFAULTS: AiteamConfig = {
  bmadRoot: "./",
  locations: DEFAULT_LOCATIONS,
  projectName: "",
  user: "",
  language: "pt-br",
  setupComplete: false,
};

let _cache: AiteamConfig | null = null;

/**
 * Load 4AITEAM-X config with priority:
 * 1. AITEAM_BMAD_ROOT env var (overrides bmadRoot only)
 * 2. aiteam.config.json at project root
 * 3. Hardcoded defaults
 *
 * Synchronous, module-level cached (safe for server components).
 * Cache is invalidated only by process restart or saveConfig().
 */
export function loadConfig(): AiteamConfig {
  if (_cache) return _cache;

  let fileConfig: Partial<AiteamConfig> = {};
  const configPath = path.resolve(process.cwd(), "aiteam.config.json");
  try {
    const raw = fs.readFileSync(configPath, "utf-8");
    fileConfig = JSON.parse(raw) as Partial<AiteamConfig>;
  } catch {
    // missing config is fine — use defaults
  }

  const envBmadRoot = process.env.AITEAM_BMAD_ROOT;

  _cache = {
    ...DEFAULTS,
    ...fileConfig,
    bmadRoot: envBmadRoot ?? fileConfig.bmadRoot ?? DEFAULTS.bmadRoot,
    locations: {
      ...DEFAULTS.locations,
      ...(fileConfig.locations ?? {}),
    },
  };

  return _cache;
}

/**
 * Persist config to aiteam.config.json and clear module cache.
 * Called only by scripts/setup.mjs — never during a running server.
 */
export function saveConfig(config: AiteamConfig): void {
  const configPath = path.resolve(process.cwd(), "aiteam.config.json");
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), "utf-8");
  _cache = null;
}

/** Exposed for testing only — clears module cache. */
export function _resetConfigCache(): void {
  _cache = null;
}
```

- [ ] **Step 2: Verify build passes**

Run: `npm run build`
Expected: Build succeeds (new file, nothing imports it yet).

- [ ] **Step 3: Commit**

```bash
git add lib/aiteam-config.ts
git commit -m "feat: add lib/aiteam-config.ts — typed config loader with env var + file + defaults priority"
```

---

## Task 3: `lib/bmad/discovery.ts` — Dynamic BMAD scanner

**Files:**
- Create: `lib/bmad/discovery.ts`

- [ ] **Step 1: Create `lib/bmad/discovery.ts`**

```ts
import fs from "fs";
import path from "path";
import os from "os";
import YAML from "yaml";

export type DiscoveredAgent = {
  id: string;        // e.g. "bmad-master"
  name: string;      // display name from CSV
  module: string;    // e.g. "core"
  csvPath: string;   // raw path from CSV: "bmad/core/agents/bmad-master.md"
  mdcPath: string;   // derived: ".cursor/rules/bmad/core/agents/bmad-master.mdc"
};

export type DiscoveryResult = {
  bmadFound: boolean;
  bmadVersion: string;
  agents: DiscoveredAgent[];
  modules: string[];
  cursorCliFound: boolean;
  cursorCliPath: string;
  cursorCliIndexPath: string;
  projectName: string;
  user: string;
  language: string;
  issues: string[];
};

/**
 * Pure function: derives the .mdc path from a CSV agent path.
 * "bmad/core/agents/bmad-master.md" → ".cursor/rules/bmad/core/agents/bmad-master.mdc"
 */
export function resolveAgentMdcPath(csvPath: string): string {
  return csvPath
    .replace(/^bmad\//, ".cursor/rules/bmad/")
    .replace(/\.md$/, ".mdc");
}

function resolveLatestVersionDir(baseDir: string): string | null {
  try {
    const versionsDir = path.join(baseDir, "versions");
    const dirs = fs
      .readdirSync(versionsDir)
      .filter((d) => /^\d{4}\.\d{1,2}\.\d{1,2}-[a-f0-9]+$/.test(d))
      .sort((a, b) => {
        const toNum = (s: string) => {
          const parts = s.split("-")[0].split(".");
          return parseInt(
            parts[0] + parts[1].padStart(2, "0") + parts[2].padStart(2, "0")
          );
        };
        return toNum(b) - toNum(a);
      });
    return dirs.length > 0 ? path.join(versionsDir, dirs[0]) : null;
  } catch {
    return null;
  }
}

function detectCursorCli(): {
  found: boolean;
  nodePath: string;
  indexPath: string;
} {
  let baseDir: string;
  let nodeBin: string;

  if (process.platform === "win32") {
    baseDir = path.join(process.env.LOCALAPPDATA ?? "", "cursor-agent");
    nodeBin = "node.exe";
  } else {
    baseDir = path.join(os.homedir(), ".cursor-agent");
    nodeBin = "node";
  }

  const versionDir = resolveLatestVersionDir(baseDir);
  const dirToUse = versionDir ?? baseDir;
  const nodePath = path.join(dirToUse, nodeBin);
  const indexPath = path.join(dirToUse, "index.js");
  const found = fs.existsSync(nodePath) && fs.existsSync(indexPath);

  return { found, nodePath, indexPath };
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (const char of line) {
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

/**
 * Scan a BMAD installation rooted at `root`.
 * Returns full discovery result including agents, modules, Cursor CLI, and project info.
 */
export function discoverBmad(root: string): DiscoveryResult {
  const absRoot = path.resolve(root);
  const issues: string[] = [];

  const manifestPath = path.join(absRoot, "bmad/_cfg/manifest.yaml");
  if (!fs.existsSync(manifestPath)) {
    return {
      bmadFound: false,
      bmadVersion: "",
      agents: [],
      modules: [],
      cursorCliFound: false,
      cursorCliPath: "",
      cursorCliIndexPath: "",
      projectName: "",
      user: "",
      language: "pt-br",
      issues: [`manifest.yaml not found at ${manifestPath}`],
    };
  }

  let bmadVersion = "";
  let modules: string[] = [];
  try {
    const manifest = YAML.parse(fs.readFileSync(manifestPath, "utf-8")) as {
      installation?: { version?: string };
      modules?: string[];
    };
    bmadVersion = manifest?.installation?.version ?? "";
    modules = manifest?.modules ?? [];
  } catch (e) {
    issues.push(`Failed to parse manifest.yaml: ${String(e)}`);
  }

  // Parse agent-manifest.csv dynamically — no hardcoded agent IDs
  const csvPath = path.join(absRoot, "bmad/_cfg/agent-manifest.csv");
  const agents: DiscoveredAgent[] = [];
  try {
    const content = fs.readFileSync(csvPath, "utf-8");
    const lines = content.split("\n").filter((l) => l.trim());
    const headers = parseCSVLine(lines[0]);
    const nameIdx = headers.indexOf("name");
    const displayNameIdx = headers.indexOf("displayName");
    const moduleIdx = headers.indexOf("module");
    const pathIdx = headers.indexOf("path");

    for (const line of lines.slice(1)) {
      const values = parseCSVLine(line);
      const agentId = values[nameIdx]?.trim() ?? "";
      if (!agentId) continue;

      const csvAgentPath = values[pathIdx]?.trim() ?? "";
      agents.push({
        id: agentId,
        name: values[displayNameIdx]?.trim() ?? agentId,
        module: values[moduleIdx]?.trim() ?? "",
        csvPath: csvAgentPath,
        mdcPath: resolveAgentMdcPath(csvAgentPath),
      });
    }
  } catch (e) {
    issues.push(`Failed to parse agent-manifest.csv: ${String(e)}`);
  }

  // Read user and language from core config
  let user = "";
  let language = "pt-br";
  try {
    const coreConfigPath = path.join(absRoot, "bmad/core/config.yaml");
    const coreContent = fs.readFileSync(coreConfigPath, "utf-8");
    const getVal = (key: string) => {
      const match = coreContent.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
      return match?.[1]?.trim().replace(/^['"]|['"]$/g, "") ?? "";
    };
    user = getVal("user_name");
    language = getVal("communication_language") || "pt-br";
  } catch (e) {
    issues.push(`Failed to read core config.yaml: ${String(e)}`);
  }

  // Read project name from first non-core module config
  let projectName = "";
  for (const mod of modules.filter((m) => m !== "core")) {
    try {
      const modConfigPath = path.join(absRoot, `bmad/${mod}/config.yaml`);
      const modContent = fs.readFileSync(modConfigPath, "utf-8");
      const match = modContent.match(/^project_name:\s*(.+)$/m);
      if (match) {
        projectName = match[1].trim().replace(/^['"]|['"]$/g, "");
        break;
      }
    } catch {
      // skip missing module configs — not all modules need config.yaml
    }
  }

  const cursor = detectCursorCli();

  return {
    bmadFound: true,
    bmadVersion,
    agents,
    modules,
    cursorCliFound: cursor.found,
    cursorCliPath: cursor.nodePath,
    cursorCliIndexPath: cursor.indexPath,
    projectName,
    user,
    language,
    issues,
  };
}
```

- [ ] **Step 2: Verify build passes**

Run: `npm run build`
Expected: Build succeeds.

- [ ] **Step 3: Commit**

```bash
git add lib/bmad/discovery.ts
git commit -m "feat: add lib/bmad/discovery.ts — dynamic BMAD scanner with cross-platform Cursor CLI detection"
```

---

## Task 4: Modify `lib/bmad/parse-agents.ts` — dynamic BMAD root

**Files:**
- Modify: `lib/bmad/parse-agents.ts`

Current hardcoded: `const BMAD_ROOT = path.resolve(process.cwd(), "bmad/_cfg");`
Change to: call `loadConfig().bmadRoot` at parse time.

- [ ] **Step 1: Update `lib/bmad/parse-agents.ts`**

Replace the file content:

```ts
import fs from "fs";
import path from "path";
import type { BmadAgent, BmadModule } from "../types";
import { loadConfig } from "@/lib/aiteam-config";

function getCfgRoot(): string {
  return path.resolve(loadConfig().bmadRoot, "bmad/_cfg");
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

export function parseAgentManifest(): BmadAgent[] {
  const filePath = path.join(getCfgRoot(), "agent-manifest.csv");
  const content = fs.readFileSync(filePath, "utf-8");
  const lines = content.split("\n").filter((l) => l.trim());

  const headers = parseCSVLine(lines[0]);

  return lines.slice(1).map((line) => {
    const values = parseCSVLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = values[i] ?? "";
    });

    return {
      name: row.name,
      displayName: row.displayName,
      title: row.title,
      icon: row.icon,
      role: row.role,
      identity: row.identity,
      communicationStyle: row.communicationStyle,
      principles: row.principles,
      module: row.module as BmadModule,
      path: row.path,
    };
  });
}
```

- [ ] **Step 2: Verify build passes**

Run: `npm run build`
Expected: Build succeeds.

- [ ] **Step 3: Commit**

```bash
git add lib/bmad/parse-agents.ts
git commit -m "feat: parse-agents uses dynamic BMAD root from loadConfig()"
```

---

## Task 5: Modify `lib/bmad/parse-config.ts` — dynamic BMAD root

**Files:**
- Modify: `lib/bmad/parse-config.ts`

- [ ] **Step 1: Update `lib/bmad/parse-config.ts`**

```ts
import fs from "fs";
import path from "path";
import YAML from "yaml";
import type { BmadConfig } from "../types";
import { loadConfig } from "@/lib/aiteam-config";

function getBmadRoot(): string {
  return path.resolve(loadConfig().bmadRoot, "bmad");
}

function getCfgRoot(): string {
  return path.resolve(loadConfig().bmadRoot, "bmad/_cfg");
}

export function parseConfig(): BmadConfig {
  const bmadRoot = getBmadRoot();
  const cfgRoot = getCfgRoot();

  const corePath = path.join(bmadRoot, "core/config.yaml");
  const bmmPath = path.join(bmadRoot, "bmm/config.yaml");
  const manifestPath = path.join(cfgRoot, "manifest.yaml");

  const core = YAML.parse(fs.readFileSync(corePath, "utf-8"));
  const bmm = YAML.parse(fs.readFileSync(bmmPath, "utf-8"));
  const manifest = YAML.parse(fs.readFileSync(manifestPath, "utf-8"));

  return {
    userName: core.user_name ?? "",
    communicationLanguage: core.communication_language ?? "pt-br",
    documentOutputLanguage: core.document_output_language ?? "pt-br",
    outputFolder: core.output_folder ?? "",
    projectName: bmm.project_name ?? "",
    version: manifest?.installation?.version ?? "",
  };
}
```

- [ ] **Step 2: Verify build passes**

Run: `npm run build`
Expected: Build succeeds.

- [ ] **Step 3: Commit**

```bash
git add lib/bmad/parse-config.ts
git commit -m "feat: parse-config uses dynamic BMAD root from loadConfig()"
```

---

## Task 6: Modify `lib/bmad/parse-persona.ts` — replace `AGENT_FILE_MAP` with dynamic discovery

**Files:**
- Modify: `lib/bmad/parse-persona.ts`

This is the largest change. The hardcoded `AGENT_FILE_MAP` (14 agents), `BMAD_RULES_ROOT`, and `BMAD_CONFIG_ROOT` are all replaced with dynamic lookup via `discoverBmad()`.

Key changes:
- `AGENT_FILE_MAP` → `getAgentMap()` that calls `discoverBmad()` once and caches as `Map<id, DiscoveredAgent>`
- `BMAD_RULES_ROOT` → resolved from `agent.mdcPath` relative to `absRoot`
- `BMAD_CONFIG_ROOT` → `path.resolve(loadConfig().bmadRoot, "bmad")`

- [ ] **Step 1: Update `lib/bmad/parse-persona.ts`**

```ts
import fs from "fs";
import path from "path";
import { loadConfig } from "@/lib/aiteam-config";
import { discoverBmad, type DiscoveredAgent } from "./discovery";

let _agentMapCache: Map<string, DiscoveredAgent> | null = null;

function getAgentMap(): Map<string, DiscoveredAgent> {
  if (_agentMapCache) return _agentMapCache;
  const { agents } = discoverBmad(loadConfig().bmadRoot);
  _agentMapCache = new Map(agents.map((a) => [a.id, a]));
  return _agentMapCache;
}

export interface AgentPersona {
  agentId: string;
  name: string;
  title: string;
  icon: string;
  role: string;
  identity: string;
  communicationStyle: string;
  principles: string;
  menuItems: string[];
}

export interface BmadModuleConfig {
  userName: string;
  communicationLanguage: string;
  documentOutputLanguage: string;
  projectName: string;
}

function extractXmlTag(content: string, tag: string): string {
  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i");
  const match = content.match(regex);
  return match?.[1]?.trim() ?? "";
}

function extractXmlAttr(content: string, tag: string, attr: string): string {
  const regex = new RegExp(`<${tag}[^>]*${attr}="([^"]*)"`, "i");
  const match = content.match(regex);
  return match?.[1]?.trim() ?? "";
}

export function parseAgentPersona(agentId: string): AgentPersona | null {
  const agent = getAgentMap().get(agentId);
  if (!agent) return null;

  const absRoot = path.resolve(loadConfig().bmadRoot);
  const filePath = path.join(absRoot, agent.mdcPath);

  try {
    const content = fs.readFileSync(filePath, "utf-8");

    const persona: AgentPersona = {
      agentId,
      name: extractXmlAttr(content, "agent", "name") || agentId,
      title: extractXmlAttr(content, "agent", "title") || "Agent",
      icon: extractXmlAttr(content, "agent", "icon") || "🤖",
      role: extractXmlTag(content, "role"),
      identity: extractXmlTag(content, "identity"),
      communicationStyle: extractXmlTag(content, "communication_style"),
      principles: extractXmlTag(content, "principles"),
      menuItems: [],
    };

    const menuMatch = content.match(/<menu>([\s\S]*?)<\/menu>/i);
    if (menuMatch) {
      const items = menuMatch[1].matchAll(
        /<item\s+cmd="([^"]*)"[^>]*>([^<]*)<\/item>/gi
      );
      for (const m of items) {
        persona.menuItems.push(`${m[1]} - ${m[2]}`);
      }
    }

    return persona;
  } catch {
    return null;
  }
}

export function parseModuleConfig(module: string): BmadModuleConfig {
  const bmadRoot = path.resolve(loadConfig().bmadRoot, "bmad");
  const configPath = path.join(bmadRoot, module, "config.yaml");
  const defaults: BmadModuleConfig = {
    userName: "User",
    communicationLanguage: "pt-br",
    documentOutputLanguage: "pt-br",
    projectName: "4AITEAM-X",
  };

  try {
    const content = fs.readFileSync(configPath, "utf-8");
    const get = (key: string) => {
      const match = content.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
      return match?.[1]?.trim().replace(/^['"]|['"]$/g, "") ?? "";
    };

    return {
      userName: get("user_name") || defaults.userName,
      communicationLanguage:
        get("communication_language") || defaults.communicationLanguage,
      documentOutputLanguage:
        get("document_output_language") || defaults.documentOutputLanguage,
      projectName: get("project_name") || defaults.projectName,
    };
  } catch {
    return defaults;
  }
}

export function getAgentMdcContent(agentId: string): string | null {
  const agent = getAgentMap().get(agentId);
  if (!agent) return null;

  const absRoot = path.resolve(loadConfig().bmadRoot);
  const filePath = path.join(absRoot, agent.mdcPath);

  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch {
    return null;
  }
}

export function buildSystemPrompt(
  persona: AgentPersona,
  config: BmadModuleConfig
): string {
  return `You are ${persona.name}, the ${persona.title} (${persona.icon}) of the BMAD framework.

## Your Role
${persona.role}

## Your Identity
${persona.identity}

## Communication Style
${persona.communicationStyle}

## Core Principles
${persona.principles}

## Context
- Project: ${config.projectName}
- User's name: ${config.userName}
- Communication language: ${config.communicationLanguage}

## Available Commands
${persona.menuItems.map((item) => `- ${item}`).join("\n")}

## Instructions
- Always respond in ${config.communicationLanguage}.
- Stay in character as ${persona.name}.
- Be concise but helpful. Keep responses under 3 paragraphs unless asked for detail.
- If the user asks to execute a workflow or command, describe what you would do, but do NOT attempt to modify files.
- Reference your available commands when relevant.`;
}
```

- [ ] **Step 2: Verify build passes**

Run: `npm run build`
Expected: Build succeeds. No TypeScript errors.

- [ ] **Step 3: Commit**

```bash
git add lib/bmad/parse-persona.ts
git commit -m "feat: parse-persona replaces hardcoded AGENT_FILE_MAP with dynamic discoverBmad() lookup"
```

---

## Task 7: Modify `lib/bmad/agent-mapping.ts` — per-module location from config

**Files:**
- Modify: `lib/bmad/agent-mapping.ts`

Currently `AGENT_DEFAULT_LOCATIONS` maps per-agent (e.g. `"bmad-master": "office"`).
The spec uses per-module mapping from `loadConfig().locations` (e.g. `"core": "office"`).
Location is derived as `locations[agent.module] ?? "workspace"`.

`AGENT_WORKFLOW_MAP` stays as-is (no change needed — it's 4AITEAM-X presentation logic, not BMAD data).

- [ ] **Step 1: Update `lib/bmad/agent-mapping.ts`**

```ts
import type { Agent, BmadAgent, Location, SessionState, SprintStatus } from "../types";
import { loadConfig } from "@/lib/aiteam-config";

const AGENT_WORKFLOW_MAP: Record<string, string[]> = {
  "bmad-master": ["party-mode", "brainstorming"],
  analyst: ["product-brief", "research", "domain-research"],
  pm: ["prd", "create-epics-and-stories"],
  architect: ["architecture", "tech-spec"],
  "ux-designer": ["create-ux-design"],
  sm: ["sprint-planning", "create-story", "story-context", "story-ready", "epic-tech-context", "code-review", "correct-course", "story-done"],
  dev: ["dev-story"],
  tea: ["test-design", "test-review", "framework", "nfr-assess"],
  "tech-writer": ["document-project"],
  "bmad-builder": ["create-module", "create-agent", "create-workflow", "edit-agent", "edit-module", "edit-workflow"],
  "game-architect": ["game-architecture"],
  "game-designer": ["brainstorm-game", "game-brief", "gdd", "narrative"],
  "game-dev": ["dev-story"],
  "game-scrum-master": ["sprint-planning", "create-story"],
};

export function mapAgentsToStatus(
  bmadAgents: BmadAgent[],
  sprint: SprintStatus,
  session?: SessionState | null
): Agent[] {
  const statuses = sprint.developmentStatus;
  const locations = loadConfig().locations;

  const totalStories = Object.keys(statuses).filter(
    (k) => !k.startsWith("epic-") && !k.endsWith("-retrospective")
  );
  const doneStories = totalStories.filter((k) => statuses[k] === "done");
  const inProgressStories = totalStories.filter(
    (k) => statuses[k] === "in-progress"
  );

  const globalProgress =
    totalStories.length > 0
      ? Math.round((doneStories.length / totalStories.length) * 100)
      : 0;

  const hasActiveSession = session?.activeWorkflow != null;
  const sessionParticipants = new Set(session?.participants ?? []);
  const sessionLocation = session?.location ?? "conference";

  return bmadAgents.map((ba) => {
    const workflows = AGENT_WORKFLOW_MAP[ba.name] ?? [];
    // Derive location from module (per-module granularity, configured in setup)
    let location: Location = (locations[ba.module] ?? "workspace") as Location;

    if (hasActiveSession && sessionParticipants.has(ba.name)) {
      location = sessionLocation;
    }

    const isInSession = hasActiveSession && sessionParticipants.has(ba.name);
    const isWorking = inProgressStories.length > 0 && workflows.length > 0;
    const allDone = totalStories.length > 0 && doneStories.length === totalStories.length;

    let status: Agent["status"] = "idle";
    if (isInSession) status = "in-meeting";
    else if (isWorking) status = "working";
    if (allDone && !isInSession) status = "idle";

    const currentStory = inProgressStories.length > 0 ? inProgressStories[0] : undefined;

    return {
      id: ba.name,
      name: ba.name.toUpperCase().replace(/-/g, " "),
      displayName: ba.displayName,
      status,
      progress: status === "working" ? globalProgress : undefined,
      location,
      workspaceId: location === "workspace" ? ba.name : undefined,
      avatar: ba.icon,
      module: ba.module,
      role: ba.role,
      title: ba.title,
      assignedWorkflows: workflows,
      currentStory,
    };
  });
}
```

- [ ] **Step 2: Verify build passes**

Run: `npm run build`
Expected: Build succeeds.

- [ ] **Step 3: Commit**

```bash
git add lib/bmad/agent-mapping.ts
git commit -m "feat: agent-mapping derives location from per-module loadConfig().locations (replaces per-agent hardcoded map)"
```

---

## Task 8: Modify `app/api/agents/command/route.ts` — cross-platform Cursor CLI via discoverBmad()

**Files:**
- Modify: `app/api/agents/command/route.ts`

Remove the Windows-only `resolveCursorAgent()` function. Replace `CURSOR_AGENT` constant with a lazy getter that reads from `discoverBmad()`. Also make `getAgentEnv()` cross-platform (removes `LOCALAPPDATA` hardcoding).

- [ ] **Step 1: Add imports for `discoverBmad` and `loadConfig`**

At the top of `app/api/agents/command/route.ts`, add two imports after the existing ones:

```ts
import { discoverBmad } from "@/lib/bmad/discovery";
import { loadConfig } from "@/lib/aiteam-config";
import os from "os";
```

- [ ] **Step 2: Replace `resolveCursorAgent()` function and `CURSOR_AGENT` constant**

Find and remove:
```ts
function resolveCursorAgent(): { node: string; index: string } {
  // ... entire function body ...
}

const CURSOR_AGENT = resolveCursorAgent();
```

Replace with:
```ts
let _cursorAgent: { node: string; index: string } | null = null;

function getCursorAgent(): { node: string; index: string } {
  if (_cursorAgent) return _cursorAgent;
  const discovery = discoverBmad(loadConfig().bmadRoot);
  _cursorAgent = {
    node: discovery.cursorCliPath,
    index: discovery.cursorCliIndexPath,
  };
  return _cursorAgent;
}
```

- [ ] **Step 3: Update `getAgentEnv()` to be cross-platform**

Find:
```ts
function getAgentEnv() {
  return {
    ...process.env,
    NODE_COMPILE_CACHE: path.join(process.env.LOCALAPPDATA ?? "", "cursor-compile-cache"),
    CURSOR_INVOKED_AS: "agent.cmd",
  };
}
```

Replace with:
```ts
function getAgentEnv() {
  const compileCache =
    process.platform === "win32"
      ? path.join(process.env.LOCALAPPDATA ?? "", "cursor-compile-cache")
      : path.join(os.homedir(), ".cursor-compile-cache");

  return {
    ...process.env,
    NODE_COMPILE_CACHE: compileCache,
    CURSOR_INVOKED_AS: "agent.cmd",
  };
}
```

- [ ] **Step 4: Replace all `CURSOR_AGENT.node` and `CURSOR_AGENT.index` usages**

Search the file for `CURSOR_AGENT.node` and `CURSOR_AGENT.index`. Replace each with `getCursorAgent().node` and `getCursorAgent().index`.

- [ ] **Step 5: Verify build passes**

Run: `npm run build`
Expected: Build succeeds with no TypeScript errors.

- [ ] **Step 6: Commit**

```bash
git add app/api/agents/command/route.ts
git commit -m "feat: command/route replaces Windows-only resolveCursorAgent() with cross-platform discoverBmad()"
```

---

## Task 9: `lib/health.ts` — startup health check

**Files:**
- Create: `lib/health.ts`

- [ ] **Step 1: Create `lib/health.ts`**

```ts
import fs from "fs";
import path from "path";
import { loadConfig } from "@/lib/aiteam-config";
import { discoverBmad } from "@/lib/bmad/discovery";

export type HealthIssue = {
  level: "error" | "warn";
  message: string;
  action: string;
};

export type HealthReport = {
  setupComplete: boolean;
  bmad: { found: boolean; root: string; version: string; agentCount: number };
  cursorCli: { found: boolean; path: string };
  config: { exists: boolean };
  issues: HealthIssue[];
};

/**
 * Run on each request to the root route.
 * Checks BMAD discovery, Cursor CLI, and config presence.
 * setupComplete is true only when all required components are healthy.
 */
export async function checkHealth(): Promise<HealthReport> {
  const config = loadConfig();
  const discovery = discoverBmad(config.bmadRoot);

  const configPath = path.resolve(process.cwd(), "aiteam.config.json");
  const configExists = fs.existsSync(configPath);

  const issues: HealthIssue[] = [];

  if (!discovery.bmadFound) {
    issues.push({
      level: "error",
      message: `BMAD não encontrado em ${config.bmadRoot}`,
      action: "Execute npm run setup",
    });
  }

  if (!discovery.cursorCliFound) {
    issues.push({
      level: "error",
      message: "Cursor Agent CLI não encontrado",
      action: "Instale o Cursor e abra o projeto pelo menos uma vez",
    });
  }

  if (!configExists) {
    issues.push({
      level: "warn",
      message: "aiteam.config.json ausente, usando defaults",
      action: "Execute npm run setup para personalizar",
    });
  }

  const setupComplete =
    configExists &&
    config.setupComplete &&
    discovery.bmadFound &&
    discovery.agents.length > 0;

  return {
    setupComplete,
    bmad: {
      found: discovery.bmadFound,
      root: config.bmadRoot,
      version: discovery.bmadVersion,
      agentCount: discovery.agents.length,
    },
    cursorCli: {
      found: discovery.cursorCliFound,
      path: discovery.cursorCliPath,
    },
    config: { exists: configExists },
    issues,
  };
}
```

- [ ] **Step 2: Verify build passes**

Run: `npm run build`
Expected: Build succeeds.

- [ ] **Step 3: Commit**

```bash
git add lib/health.ts
git commit -m "feat: add lib/health.ts — startup health check for BMAD, Cursor CLI, and config presence"
```

---

## Task 10: Health gate in `app/page.tsx` + `app/setup/page.tsx`

**Files:**
- Modify: `app/page.tsx`
- Create: `app/setup/page.tsx`

- [ ] **Step 1: Update `app/page.tsx` to redirect when not configured**

```tsx
import { redirect } from "next/navigation";
import { checkHealth } from "@/lib/health";
import { AgentsProvider } from "@/components/AgentsProvider";
import { Layout } from "@/components/Layout";
import { MainContent } from "@/components/MainContent";

export default async function Home() {
  const health = await checkHealth();
  if (!health.setupComplete) redirect("/setup");

  return (
    <AgentsProvider>
      <Layout>
        <MainContent />
      </Layout>
    </AgentsProvider>
  );
}
```

- [ ] **Step 2: Create `app/setup/` directory and `app/setup/page.tsx`**

```tsx
import { checkHealth } from "@/lib/health";
import { SetupRefreshButton } from "./SetupRefreshButton";

export default async function SetupPage() {
  const health = await checkHealth();

  if (health.setupComplete) {
    // Redirect to dashboard via meta — avoids Next.js redirect loop
    return (
      <html>
        <head>
          <meta httpEquiv="refresh" content="0;url=/" />
        </head>
        <body />
      </html>
    );
  }

  return (
    <div className="setup-page">
      <h1 className="setup-title">4AITEAM-X — Setup</h1>

      <div className="setup-section">
        <h2>Status do Sistema</h2>
        <div className="health-grid">
          <HealthRow
            label="BMAD"
            ok={health.bmad.found}
            detail={
              health.bmad.found
                ? `v${health.bmad.version} — ${health.bmad.agentCount} agentes em ${health.bmad.root}`
                : `Não encontrado em ${health.bmad.root}`
            }
          />
          <HealthRow
            label="Cursor CLI"
            ok={health.cursorCli.found}
            detail={
              health.cursorCli.found
                ? health.cursorCli.path
                : "Não encontrado"
            }
          />
          <HealthRow
            label="Config"
            ok={health.config.exists}
            warn={!health.config.exists}
            detail={
              health.config.exists
                ? "aiteam.config.json presente"
                : "Usando configuração padrão"
            }
          />
        </div>
      </div>

      {health.issues.length > 0 && (
        <div className="setup-section">
          <h2>Ações Necessárias</h2>
          <ul className="issue-list">
            {health.issues.map((issue, i) => (
              <li key={i} className={`issue issue--${issue.level}`}>
                <span className="issue-icon">
                  {issue.level === "error" ? "✗" : "⚠"}
                </span>
                <span className="issue-message">{issue.message}</span>
                <span className="issue-action">→ {issue.action}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="setup-section">
        <h2>Como Configurar</h2>
        <p>Execute no terminal, na pasta do projeto:</p>
        <pre className="setup-command">npm run setup</pre>
        <p className="setup-hint">
          O wizard guiará você pela configuração em cerca de 2 minutos.
        </p>
      </div>

      <SetupRefreshButton />
    </div>
  );
}

function HealthRow({
  label,
  ok,
  warn = false,
  detail,
}: {
  label: string;
  ok: boolean;
  warn?: boolean;
  detail: string;
}) {
  const icon = ok ? "✓" : warn ? "⚠" : "✗";
  const cls = ok ? "health-ok" : warn ? "health-warn" : "health-error";
  return (
    <div className={`health-row ${cls}`}>
      <span className="health-icon">{icon}</span>
      <span className="health-label">{label}</span>
      <span className="health-detail">{detail}</span>
    </div>
  );
}
```

- [ ] **Step 3: Create `app/setup/SetupRefreshButton.tsx`** (client component for the refresh button)

```tsx
"use client";

import { useRouter } from "next/navigation";

export function SetupRefreshButton() {
  const router = useRouter();
  return (
    <button className="setup-refresh-btn" onClick={() => router.refresh()}>
      ↻ Verificar novamente
    </button>
  );
}
```

- [ ] **Step 4: Add setup page styles to `app/globals.css`**

Add at the end of `app/globals.css`:

```css
/* ── Setup Page ─────────────────────────────────────────────── */
.setup-page {
  font-family: var(--font-pixel, 'VT323', monospace);
  max-width: 680px;
  margin: 60px auto;
  padding: 0 24px;
  color: var(--color-text, #e0e0e0);
}

.setup-title {
  font-size: 2rem;
  color: var(--color-accent, #00ff88);
  margin-bottom: 32px;
  letter-spacing: 2px;
}

.setup-section {
  border: 1px solid var(--color-border, #333);
  padding: 20px;
  margin-bottom: 20px;
  background: var(--color-surface, #111);
}

.setup-section h2 {
  font-size: 1.1rem;
  color: var(--color-accent, #00ff88);
  margin: 0 0 16px 0;
  text-transform: uppercase;
  letter-spacing: 1px;
}

.health-grid { display: flex; flex-direction: column; gap: 8px; }

.health-row {
  display: grid;
  grid-template-columns: 20px 100px 1fr;
  gap: 12px;
  font-size: 0.9rem;
  padding: 4px 0;
}

.health-ok .health-icon { color: #00ff88; }
.health-warn .health-icon { color: #ffaa00; }
.health-error .health-icon { color: #ff4444; }

.health-label { font-weight: bold; text-transform: uppercase; }
.health-detail { color: var(--color-text-muted, #888); word-break: break-all; }

.issue-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 10px; }

.issue {
  display: grid;
  grid-template-columns: 20px 1fr;
  grid-template-rows: auto auto;
  gap: 2px 12px;
  font-size: 0.9rem;
}

.issue--error .issue-icon { color: #ff4444; }
.issue--warn .issue-icon { color: #ffaa00; }
.issue-icon { grid-row: span 2; align-self: center; font-size: 1.2rem; }
.issue-message { font-weight: bold; }
.issue-action { color: var(--color-text-muted, #888); font-size: 0.85rem; }

.setup-command {
  background: var(--color-bg-code, #1a1a1a);
  border: 1px solid var(--color-border, #333);
  padding: 12px 16px;
  font-family: var(--font-pixel, monospace);
  color: var(--color-accent, #00ff88);
  font-size: 1rem;
  margin: 12px 0;
}

.setup-hint { color: var(--color-text-muted, #888); font-size: 0.85rem; margin: 4px 0 0; }

.setup-refresh-btn {
  background: transparent;
  border: 1px solid var(--color-accent, #00ff88);
  color: var(--color-accent, #00ff88);
  font-family: var(--font-pixel, monospace);
  font-size: 1rem;
  padding: 8px 20px;
  cursor: pointer;
  letter-spacing: 1px;
  margin-top: 8px;
  transition: background 0.15s;
}

.setup-refresh-btn:hover {
  background: rgba(0, 255, 136, 0.08);
}
```

- [ ] **Step 5: Verify build passes**

Run: `npm run build`
Expected: Build succeeds. If any TypeScript errors about async page.tsx, ensure `checkHealth()` is `async` (it already is).

- [ ] **Step 6: Commit**

```bash
git add app/page.tsx app/setup/page.tsx app/setup/SetupRefreshButton.tsx app/globals.css
git commit -m "feat: health gate on app/page.tsx redirects to /setup when BMAD or config missing"
```

---

## Task 11: `scripts/setup.mjs` — Interactive setup CLI

**Files:**
- Create: `scripts/setup.mjs`

This is a standalone plain ES module script — no TypeScript, no Next.js imports. It reimplements the minimal discovery logic needed for the wizard (reading manifest.yaml, agent-manifest.csv, config.yaml, detecting Cursor CLI). It can import `yaml` from `node_modules` since it's already a project dependency.

- [ ] **Step 1: Create `scripts/` directory (if not present) and `scripts/setup.mjs`**

```mjs
#!/usr/bin/env node
/**
 * 4AITEAM-X Setup Wizard
 * Run with: node scripts/setup.mjs  (or npm run setup)
 *
 * Guides through 6 steps:
 * 1. Check existing config
 * 2. Discover BMAD installation
 * 3. Check Cursor CLI
 * 4. Confirm project info (projectName, user, language)
 * 5. Assign module locations
 * 6. Create memory files + write config
 */

import readline from "readline/promises";
import fs from "fs";
import path from "path";
import os from "os";
import { stdin as input, stdout as output } from "process";
import YAML from "yaml";

// ── Colours ──────────────────────────────────────────────────────
const C = {
  green:  (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  red:    (s) => `\x1b[31m${s}\x1b[0m`,
  cyan:   (s) => `\x1b[36m${s}\x1b[0m`,
  bold:   (s) => `\x1b[1m${s}\x1b[0m`,
  dim:    (s) => `\x1b[2m${s}\x1b[0m`,
};

const CONFIG_PATH = path.resolve(process.cwd(), "aiteam.config.json");
const MEMORY_DIR  = path.resolve(process.cwd(), ".memory");

// ── Discovery helpers (plain JS, no TS imports) ───────────────────

function parseCSVLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (const char of line) {
    if (char === '"') { inQuotes = !inQuotes; }
    else if (char === "," && !inQuotes) { result.push(current); current = ""; }
    else { current += char; }
  }
  result.push(current);
  return result;
}

function discoverBmad(root) {
  const absRoot = path.resolve(root);
  const manifestPath = path.join(absRoot, "bmad/_cfg/manifest.yaml");

  if (!fs.existsSync(manifestPath)) {
    return { bmadFound: false };
  }

  let bmadVersion = "";
  let modules = [];
  try {
    const manifest = YAML.parse(fs.readFileSync(manifestPath, "utf-8"));
    bmadVersion = manifest?.installation?.version ?? "";
    modules = manifest?.modules ?? [];
  } catch { /* ignore */ }

  const agents = [];
  try {
    const csvPath = path.join(absRoot, "bmad/_cfg/agent-manifest.csv");
    const content = fs.readFileSync(csvPath, "utf-8");
    const lines = content.split("\n").filter((l) => l.trim());
    const headers = parseCSVLine(lines[0]);
    const nameIdx    = headers.indexOf("name");
    const moduleIdx  = headers.indexOf("module");
    const pathIdx    = headers.indexOf("path");
    for (const line of lines.slice(1)) {
      const values = parseCSVLine(line);
      const id = values[nameIdx]?.trim() ?? "";
      if (id) agents.push({ id, module: values[moduleIdx]?.trim() ?? "", csvPath: values[pathIdx]?.trim() ?? "" });
    }
  } catch { /* ignore */ }

  let user = "", language = "pt-br", projectName = "";
  try {
    const coreContent = fs.readFileSync(path.join(absRoot, "bmad/core/config.yaml"), "utf-8");
    const getVal = (key) => {
      const m = coreContent.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
      return m?.[1]?.trim().replace(/^['"]|['"]$/g, "") ?? "";
    };
    user     = getVal("user_name");
    language = getVal("communication_language") || "pt-br";
  } catch { /* ignore */ }

  for (const mod of modules.filter((m) => m !== "core")) {
    try {
      const modContent = fs.readFileSync(path.join(absRoot, `bmad/${mod}/config.yaml`), "utf-8");
      const m = modContent.match(/^project_name:\s*(.+)$/m);
      if (m) { projectName = m[1].trim().replace(/^['"]|['"]$/g, ""); break; }
    } catch { /* ignore */ }
  }

  return { bmadFound: true, bmadVersion, modules, agents, user, language, projectName };
}

function detectCursorCli() {
  let baseDir, nodeBin;
  if (process.platform === "win32") {
    baseDir = path.join(process.env.LOCALAPPDATA ?? "", "cursor-agent");
    nodeBin = "node.exe";
  } else {
    baseDir = path.join(os.homedir(), ".cursor-agent");
    nodeBin = "node";
  }

  let dirToUse = baseDir;
  const versionsDir = path.join(baseDir, "versions");
  try {
    const dirs = fs.readdirSync(versionsDir)
      .filter((d) => /^\d{4}\.\d{1,2}\.\d{1,2}-[a-f0-9]+$/.test(d))
      .sort((a, b) => {
        const toNum = (s) => { const p = s.split("-")[0].split("."); return parseInt(p[0] + p[1].padStart(2,"0") + p[2].padStart(2,"0")); };
        return toNum(b) - toNum(a);
      });
    if (dirs.length > 0) dirToUse = path.join(versionsDir, dirs[0]);
  } catch { /* ignore */ }

  const nodePath  = path.join(dirToUse, nodeBin);
  const indexPath = path.join(dirToUse, "index.js");
  return { found: fs.existsSync(nodePath) && fs.existsSync(indexPath), nodePath, indexPath };
}

// ── Wizard ────────────────────────────────────────────────────────

const LOCATION_OPTIONS = ["conference", "office", "kitchen", "workspace"];

const MODULE_DEFAULT_LOCATIONS = {
  core:  "office",
  bmm:   "conference",
  bmgd:  "workspace",
  bmb:   "workspace",
};

async function main() {
  const rl = readline.createInterface({ input, output });
  const ask = (q) => rl.question(q);

  console.log("\n" + C.bold(C.cyan("╔══════════════════════════════╗")));
  console.log(C.bold(C.cyan("║  4AITEAM-X — Wizard de Setup  ║")));
  console.log(C.bold(C.cyan("╚══════════════════════════════╝")) + "\n");

  // ── Step 1: Check existing config ──────────────────────────────
  if (fs.existsSync(CONFIG_PATH)) {
    const ans = await ask(C.yellow("Config existente encontrada. Reconfigurar? [s/N]: "));
    if (ans.trim().toLowerCase() !== "s") {
      console.log(C.green("\nSetup cancelado. Config atual mantida."));
      rl.close();
      return;
    }
  }

  // ── Step 2: Discover BMAD ──────────────────────────────────────
  console.log("\n" + C.bold("Passo 2: Buscando instalação BMAD..."));
  let bmadRoot = "./";
  let discovery = discoverBmad(bmadRoot);

  if (!discovery.bmadFound) {
    console.log(C.yellow(`  BMAD não encontrado em ${path.resolve(bmadRoot)}.`));
    let attempts = 0;
    while (!discovery.bmadFound && attempts < 3) {
      const provided = await ask("  Informe o caminho para a raiz do projeto BMAD: ");
      bmadRoot = provided.trim();
      discovery = discoverBmad(bmadRoot);
      if (!discovery.bmadFound) {
        console.log(C.red("  ✗ BMAD não encontrado nesse caminho. Tente novamente."));
      }
      attempts++;
    }
    if (!discovery.bmadFound) {
      console.log(C.red("\nNão foi possível localizar o BMAD. Abortando."));
      console.log(C.dim("  Dica: defina AITEAM_BMAD_ROOT no .env.local para instâncias externas."));
      rl.close();
      return;
    }
    console.log(C.dim("  Dica: defina AITEAM_BMAD_ROOT no .env.local para não precisar informar o caminho novamente."));
  }

  console.log(C.green(`  ✓ BMAD v${discovery.bmadVersion} encontrado — ${discovery.agents.length} agentes, ${discovery.modules.length} módulos`));

  // ── Step 3: Check Cursor CLI ───────────────────────────────────
  console.log("\n" + C.bold("Passo 3: Verificando Cursor Agent CLI..."));
  const cursor = detectCursorCli();
  if (cursor.found) {
    console.log(C.green(`  ✓ Cursor CLI encontrado em ${cursor.nodePath}`));
  } else {
    console.log(C.yellow("  ⚠ Cursor Agent CLI não encontrado."));
    console.log(C.dim("    Instale o Cursor (cursor.com) e abra o projeto ao menos uma vez para gerar o CLI."));
    console.log(C.dim("    Você pode continuar o setup e instalar o Cursor depois."));
  }

  // ── Step 4: Confirm project info ──────────────────────────────
  console.log("\n" + C.bold("Passo 4: Informações do projeto"));

  let projectName = discovery.projectName || "";
  let user        = discovery.user || "";
  let language    = discovery.language || "pt-br";

  const pn = await ask(`  Nome do projeto [${projectName || "4AITEAM-X"}]: `);
  if (pn.trim()) projectName = pn.trim();
  if (!projectName) projectName = "4AITEAM-X";

  const un = await ask(`  Seu nome [${user || "User"}]: `);
  if (un.trim()) user = un.trim();
  if (!user) user = "User";

  const lg = await ask(`  Idioma de comunicação [${language}]: `);
  if (lg.trim()) language = lg.trim();

  // ── Step 5: Assign module locations ───────────────────────────
  console.log("\n" + C.bold("Passo 5: Localização dos módulos"));
  console.log(C.dim("  Defina em qual sala cada módulo de agentes será exibido."));
  console.log(C.dim("  Salas disponíveis: conference, office, kitchen, workspace\n"));

  const locations = {};
  const agentsByModule = {};
  for (const agent of discovery.agents) {
    agentsByModule[agent.module] = (agentsByModule[agent.module] ?? 0) + 1;
  }

  for (const mod of discovery.modules) {
    const count = agentsByModule[mod] ?? 0;
    const defaultLoc = MODULE_DEFAULT_LOCATIONS[mod] ?? "workspace";
    const ans = await ask(`  Módulo "${C.cyan(mod)}" (${count} agentes) → ${C.yellow(defaultLoc)} [S/n]: `);
    if (ans.trim().toLowerCase() === "n") {
      let loc = "";
      while (!LOCATION_OPTIONS.includes(loc)) {
        loc = (await ask(`    Escolha (${LOCATION_OPTIONS.join(" / ")}): `)).trim().toLowerCase();
        if (!LOCATION_OPTIONS.includes(loc)) console.log(C.red(`    Inválido. Opções: ${LOCATION_OPTIONS.join(", ")}`));
      }
      locations[mod] = loc;
    } else {
      locations[mod] = defaultLoc;
    }
  }

  // ── Step 6: Create memory files + write config ─────────────────
  console.log("\n" + C.bold("Passo 6: Criando arquivos de memória e salvando config..."));

  // Ensure .memory dir exists
  if (!fs.existsSync(MEMORY_DIR)) {
    fs.mkdirSync(MEMORY_DIR, { recursive: true });
  }

  // Create .memory/_project.md if not exists
  const projectMemPath = path.join(MEMORY_DIR, "_project.md");
  if (!fs.existsSync(projectMemPath)) {
    fs.writeFileSync(projectMemPath, `# ${projectName}\n\nContexto compartilhado do projeto para todos os agentes 4AITEAM-X.\n`, "utf-8");
    console.log(C.green("  ✓ .memory/_project.md criado"));
  } else {
    console.log(C.dim("  · .memory/_project.md já existe, mantido"));
  }

  // Create .memory/{agent-id}.md for each discovered agent
  let created = 0, skipped = 0;
  for (const agent of discovery.agents) {
    const memPath = path.join(MEMORY_DIR, `${agent.id}.md`);
    if (!fs.existsSync(memPath)) {
      fs.writeFileSync(memPath, `# ${agent.id}\n\nBanco de memória para o agente ${agent.id}.\n\n## Decisões\n\n## Aprendizados\n\n## Contexto\n`, "utf-8");
      created++;
    } else {
      skipped++;
    }
  }
  if (created > 0) console.log(C.green(`  ✓ ${created} arquivos de memória de agente criados`));
  if (skipped > 0) console.log(C.dim(`  · ${skipped} arquivos de memória já existentes, mantidos`));

  // Write aiteam.config.json
  const config = {
    bmadRoot,
    locations,
    projectName,
    user,
    language,
    setupComplete: true,
  };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), "utf-8");
  console.log(C.green("  ✓ aiteam.config.json salvo"));

  // ── Summary ────────────────────────────────────────────────────
  console.log("\n" + C.bold(C.green("══════════════════════════════")));
  console.log(C.bold(C.green("  Setup concluído com sucesso!")));
  console.log(C.bold(C.green("══════════════════════════════")));
  console.log(`\n  Projeto:  ${C.cyan(projectName)}`);
  console.log(`  Usuário:  ${C.cyan(user)}`);
  console.log(`  BMAD:     ${C.cyan(path.resolve(bmadRoot))} (v${discovery.bmadVersion})`);
  console.log(`  Agentes:  ${C.cyan(String(discovery.agents.length))}`);
  console.log(`  Cursor:   ${cursor.found ? C.green("✓ encontrado") : C.yellow("⚠ não encontrado (instale depois)")}`);
  console.log("\n  Inicie o servidor com: " + C.cyan("npm run dev") + "\n");

  rl.close();
}

main().catch((err) => {
  console.error("\n" + C.red("Erro no setup:"), err);
  process.exit(1);
});
```

- [ ] **Step 2: Test the setup script manually**

Run: `node scripts/setup.mjs`
Expected: Wizard runs, detects existing BMAD installation, goes through all 6 steps, writes `aiteam.config.json`.

- [ ] **Step 3: Verify that `aiteam.config.json` is gitignored**

Run: `git status`
Expected: `aiteam.config.json` does NOT appear as untracked.

- [ ] **Step 4: Commit**

```bash
git add scripts/setup.mjs
git commit -m "feat: add scripts/setup.mjs — interactive 6-step setup wizard for 4AITEAM-X portability"
```

---

## Final Verification

- [ ] **Run full build**

```bash
npm run build && npm run lint
```
Expected: Both pass with no errors.

- [ ] **Manual end-to-end test**

1. Run `npm run setup` — wizard should complete successfully
2. Run `npm run dev` — dashboard should load (no redirect to /setup)
3. Temporarily rename `aiteam.config.json` → `aiteam.config.json.bak`
4. Run `npm run dev` — should redirect to `/setup` page
5. Restore the file
6. Verify agent list loads, agent chat still works

- [ ] **Final commit (if any lint/build fixes needed)**

```bash
git add -p  # stage only necessary fixes
git commit -m "fix: portability post-review fixes"
```

- [ ] **Use `superpowers:finishing-a-development-branch`** to merge and push.
