# Memory Vault Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir o sistema de memória flat por um vault estruturado por categorias (decisions/lessons/tasks/projects/handoffs) com busca BM25, ciclo de sessão automático (wake/sleep/checkpoint/recover) e dashboard visual modal.

**Architecture:** `lib/memory/` contém 6 módulos puros (types, vault, search, session, inject, migrate) consumidos por API routes em `app/api/memory/`. O frontend (`MainContent`, `SpeechBubbleOverlay`, `MemoryVault`) se comunica exclusivamente via fetch — nunca importa `lib/memory/` diretamente (server-only).

**Tech Stack:** Next.js 15 App Router, TypeScript 5, minisearch (BM25), Vitest (testes unitários), fs/path (Node.js built-in).

**Spec:** `docs/superpowers/specs/2026-03-16-memory-vault-design.md`

---

## Chunk 1: Fundação — Dependências, Tipos e Vault

---

### Task 1: Instalar dependências e configurar Vitest

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`

- [ ] **Step 1: Instalar minisearch e vitest**

```bash
npm install minisearch
npm install --save-dev vitest @vitest/coverage-v8
```

Expected: `package.json` atualizado com `"minisearch"` em `dependencies` e `"vitest"` em `devDependencies`.

- [ ] **Step 2: Criar vitest.config.ts na raiz**

```typescript
// vitest.config.ts
import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
```

- [ ] **Step 3: Adicionar script de teste ao package.json**

Em `package.json`, adicionar na seção `"scripts"`:
```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 4: Verificar que Vitest funciona**

```bash
npm test
```

Expected: `No test files found` — sem erros de configuração.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json vitest.config.ts
git commit -m "chore: add minisearch and vitest"
```

---

### Task 2: Tipos canônicos — mover ConversationMessage para lib/memory/types.ts

**Files:**
- Create: `lib/memory/types.ts`
- Modify: `components/MainContent.tsx` (remover declaração local, re-exportar)
- Modify: `components/SpeechBubbleOverlay.tsx` (atualizar import)

**Por quê:** `ConversationMessage` é declarado em um client component mas precisa ser usado em módulos server-side (`lib/memory/`, API routes). Mover para `lib/memory/types.ts` resolve a dependência circular.

- [ ] **Step 1: Criar lib/memory/types.ts**

```typescript
// lib/memory/types.ts

export type VaultCategory = "decisions" | "lessons" | "tasks" | "projects" | "handoffs";

export const VAULT_CATEGORIES: VaultCategory[] = [
  "decisions", "lessons", "tasks", "projects", "handoffs",
];

/**
 * Movido de components/MainContent.tsx.
 * Campo `internal` marca mensagens geradas internamente (ex: handoff summary)
 * que não devem ser renderizadas na UI nem persistidas no histórico.
 */
export interface ConversationMessage {
  role: "user" | "agent";
  text: string;
  internal?: boolean;
}

export interface VaultEntry {
  id: string;           // Date.now().toString() — identificador único
  date: string;         // ISO datetime para display (ex: "2026-03-16T14:32")
  content: string;      // conteúdo markdown da entrada
  tags: string[];       // extraídas do conteúdo via regex /#(\w+)/g
  agentId: string;
  category: VaultCategory;
}

export interface Checkpoint {
  agentId: string;
  savedAt: number;      // Date.now() — numérico para comparação direta
  messages: ConversationMessage[];
  chatId?: string;
}

export interface SearchResult {
  entry: VaultEntry;
  score: number;
  snippet: string;      // trecho de ~120 chars com match destacado
}

export interface InjectContext {
  projectContext: string;
  handoff?: string;
  decisions: SearchResult[];
  lessons: SearchResult[];
  tasks: string[];
  tokenEstimate: number;
  recovering?: boolean;  // true se há checkpoint recente para recuperar
  recoverySnapshot?: ConversationMessage[];
}
```

- [ ] **Step 2: Atualizar components/MainContent.tsx — remover declaração e re-exportar**

Em `MainContent.tsx`, localizar as linhas:
```typescript
export interface ConversationMessage {
  role: "user" | "agent";
  text: string;
}
```

Substituir por:
```typescript
export type { ConversationMessage } from "@/lib/memory/types";
```

Adicionar o import no topo do arquivo (junto aos outros imports de lib):
```typescript
import type { ConversationMessage } from "@/lib/memory/types";
```

- [ ] **Step 3: Atualizar components/SpeechBubbleOverlay.tsx — corrigir import**

Localizar:
```typescript
import type { AgentResponse, ConversationMessage } from "./MainContent";
```

Substituir por:
```typescript
import type { AgentResponse } from "./MainContent";
import type { ConversationMessage } from "@/lib/memory/types";
```

- [ ] **Step 4: Verificar que o build passa**

```bash
npm run build
```

Expected: build sem erros de tipo.

- [ ] **Step 5: Commit**

```bash
git add lib/memory/types.ts components/MainContent.tsx components/SpeechBubbleOverlay.tsx
git commit -m "refactor: move ConversationMessage to lib/memory/types"
```

---

### Task 3: lib/memory/vault.ts — CRUD com write queue serializado

**Files:**
- Create: `lib/memory/vault.ts`
- Create: `lib/memory/__tests__/vault.test.ts`

- [ ] **Step 1: Escrever os testes primeiro (TDD)**

```typescript
// lib/memory/__tests__/vault.test.ts
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import path from "path";
import os from "os";

// Usar diretório temporário para não poluir .memory real
let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vault-test-"));
  process.env.MEMORY_DIR_OVERRIDE = tmpDir;
});

afterEach(async () => {
  // Resetar módulos garante que singletons (writeQueue, _ms) sejam
  // reiniciados entre testes, evitando estado compartilhado.
  vi.resetModules();
  delete process.env.MEMORY_DIR_OVERRIDE;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("vault", () => {
  it("appendEntry cria arquivo e retorna entrada com id único", async () => {
    const { appendEntry } = await import("../vault");
    const entry = await appendEntry("architect", "decisions", "Usar SSE ao invés de WebSocket", ["sse"]);
    expect(entry.id).toBeTruthy();
    expect(entry.agentId).toBe("architect");
    expect(entry.category).toBe("decisions");
    expect(entry.tags).toContain("sse");
  });

  it("readCategory retorna entradas em ordem cronológica inversa", async () => {
    const { appendEntry, readCategory } = await import("../vault");
    await appendEntry("architect", "decisions", "Decisão A");
    await new Promise((r) => setTimeout(r, 2)); // garantir timestamp diferente
    await appendEntry("architect", "decisions", "Decisão B");
    const entries = await readCategory("architect", "decisions");
    expect(entries.length).toBe(2);
    expect(entries[0].content).toBe("Decisão B"); // mais recente primeiro
  });

  it("updateEntry substitui conteúdo pelo id", async () => {
    const { appendEntry, updateEntry, readCategory } = await import("../vault");
    const entry = await appendEntry("dev", "lessons", "Lição original");
    await updateEntry("dev", "lessons", entry.id, "Lição atualizada");
    const entries = await readCategory("dev", "lessons");
    expect(entries[0].content).toBe("Lição atualizada");
  });

  it("deleteEntry remove entrada pelo id", async () => {
    const { appendEntry, deleteEntry, readCategory } = await import("../vault");
    const entry = await appendEntry("dev", "lessons", "Para deletar");
    await deleteEntry("dev", "lessons", entry.id);
    const entries = await readCategory("dev", "lessons");
    expect(entries.length).toBe(0);
  });

  it("listAgents retorna agentes com vault existente", async () => {
    const { appendEntry, listAgents } = await import("../vault");
    await appendEntry("architect", "decisions", "d1");
    await appendEntry("dev", "lessons", "l1");
    const agents = await listAgents();
    expect(agents).toContain("architect");
    expect(agents).toContain("dev");
  });

  it("getCategoryCounts retorna contagem por categoria", async () => {
    const { appendEntry, getCategoryCounts } = await import("../vault");
    await appendEntry("pm", "decisions", "d1");
    await appendEntry("pm", "decisions", "d2");
    await appendEntry("pm", "lessons", "l1");
    const counts = await getCategoryCounts("pm");
    expect(counts.decisions).toBe(2);
    expect(counts.lessons).toBe(1);
    expect(counts.tasks).toBe(0);
  });

  it("tags são extraídas do conteúdo automaticamente", async () => {
    const { appendEntry } = await import("../vault");
    const entry = await appendEntry("analyst", "lessons", "Aprendi sobre #nextjs e #typescript");
    expect(entry.tags).toContain("nextjs");
    expect(entry.tags).toContain("typescript");
  });
});
```

- [ ] **Step 2: Rodar testes para confirmar falha**

```bash
npm test lib/memory/__tests__/vault.test.ts
```

Expected: FAIL — `Cannot find module '../vault'`

- [ ] **Step 3: Implementar lib/memory/vault.ts**

```typescript
// lib/memory/vault.ts
import fs from "fs";
import path from "path";
import type { VaultEntry, VaultCategory } from "./types";
import { VAULT_CATEGORIES } from "./types";

function memoryDir(): string {
  return process.env.MEMORY_DIR_OVERRIDE ?? path.resolve(process.cwd(), ".memory");
}

function agentDir(agentId: string): string {
  return path.join(memoryDir(), agentId);
}

function categoryPath(agentId: string, category: VaultCategory): string {
  return path.join(agentDir(agentId), `${category}.md`);
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

/** Extrai tags #tag do conteúdo */
function extractTags(content: string): string[] {
  const matches = content.match(/#(\w+)/g) ?? [];
  return matches.map((t) => t.slice(1));
}

/** Formata timestamp para display */
function formatDate(ts: number): string {
  return new Date(ts).toISOString().slice(0, 16); // "2026-03-16T14:32"
}

/** Serializa VaultEntry[] para markdown */
function entriesToMarkdown(entries: VaultEntry[]): string {
  return entries
    .map((e) => {
      const tagStr = e.tags.length > 0 ? ` · ${e.tags.map((t) => `#${t}`).join(" ")}` : "";
      return `<!-- id:${e.id} -->\n## ${e.date}${tagStr}\n\n${e.content}\n\n---`;
    })
    .join("\n\n");
}

/** Parseia markdown para VaultEntry[] */
function markdownToEntries(agentId: string, category: VaultCategory, content: string): VaultEntry[] {
  const blocks = content.split(/\n---\n?/).filter((b) => b.trim());
  return blocks
    .map((block): VaultEntry | null => {
      const idMatch = block.match(/<!-- id:(\d+) -->/);
      const headerMatch = block.match(/## ([\dT:\-]+)(?: · (.+))?/);
      if (!headerMatch) return null;

      const id = idMatch?.[1] ?? Date.now().toString();
      const date = headerMatch[1];

      const tagLine = headerMatch[2] ?? "";
      const tags = tagLine ? tagLine.match(/#(\w+)/g)?.map((t) => t.slice(1)) ?? [] : [];
      const entryContent = block
        .replace(/<!-- id:\d+ -->/, "")
        .replace(/## [\dT:\-]+(?:\s·\s.+)?/, "")
        .trim();

      return { id, date, content: entryContent, tags, agentId, category };
    })
    .filter((e): e is VaultEntry => e !== null)
    .sort((a, b) => Number(b.id) - Number(a.id)); // mais recente primeiro
}

// ─── ID Generator ───────────────────────────────────────────────────────────
// Monotônico: garante IDs únicos mesmo em chamadas no mesmo milissegundo.
let _lastId = 0;
function uniqueId(): string {
  const now = Date.now();
  _lastId = now > _lastId ? now : _lastId + 1;
  return _lastId.toString();
}

// ─── Write Queue ────────────────────────────────────────────────────────────
// Exportado para que search.ts possa enfileirar updateIndex na mesma chain.
export let writeQueue: Promise<void> = Promise.resolve();

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(fn);
  writeQueue = result.then(
    () => {},
    () => {}
  );
  return result;
}

// ─── Public API ─────────────────────────────────────────────────────────────

export async function readCategory(agentId: string, category: VaultCategory): Promise<VaultEntry[]> {
  const filePath = categoryPath(agentId, category);
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, "utf-8");
  return markdownToEntries(agentId, category, content);
}

export async function appendEntry(
  agentId: string,
  category: VaultCategory,
  content: string,
  tags?: string[]
): Promise<VaultEntry> {
  const id = uniqueId();
  const date = formatDate(Number(id));
  const extractedTags = tags ?? extractTags(content);
  const entry: VaultEntry = { id, date, content, tags: extractedTags, agentId, category };

  return enqueue(async () => {
    ensureDir(agentDir(agentId));
    const filePath = categoryPath(agentId, category);
    const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf-8") : "";
    const entries = markdownToEntries(agentId, category, existing);
    entries.unshift(entry); // mais recente primeiro
    fs.writeFileSync(filePath, entriesToMarkdown(entries), "utf-8");

    // Atualizar índice BM25 — import lazy para evitar circular dep na inicialização
    const { updateIndex } = await import("./search");
    await updateIndex(entry);

    return entry;
  });
}

export async function updateEntry(
  agentId: string,
  category: VaultCategory,
  id: string,
  newContent: string
): Promise<void> {
  return enqueue(async () => {
    const filePath = categoryPath(agentId, category);
    if (!fs.existsSync(filePath)) return;
    const existing = fs.readFileSync(filePath, "utf-8");
    const entries = markdownToEntries(agentId, category, existing);
    const idx = entries.findIndex((e) => e.id === id);
    if (idx === -1) return;
    entries[idx] = { ...entries[idx], content: newContent, tags: extractTags(newContent) };
    fs.writeFileSync(filePath, entriesToMarkdown(entries), "utf-8");
  });
}

export async function deleteEntry(
  agentId: string,
  category: VaultCategory,
  id: string
): Promise<void> {
  return enqueue(async () => {
    const filePath = categoryPath(agentId, category);
    if (!fs.existsSync(filePath)) return;
    const existing = fs.readFileSync(filePath, "utf-8");
    const entries = markdownToEntries(agentId, category, existing).filter((e) => e.id !== id);
    fs.writeFileSync(filePath, entriesToMarkdown(entries), "utf-8");
  });
}

// Diretórios reservados que não são agentes
const RESERVED_DIRS = new Set(["conversations", ".vault"]);

export async function listAgents(): Promise<string[]> {
  const dir = memoryDir();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith(".") && !RESERVED_DIRS.has(d.name))
    .map((d) => d.name);
}

export async function getCategoryCounts(agentId: string): Promise<Record<VaultCategory, number>> {
  const counts = Object.fromEntries(VAULT_CATEGORIES.map((c) => [c, 0])) as Record<VaultCategory, number>;
  for (const cat of VAULT_CATEGORIES) {
    const entries = await readCategory(agentId, cat);
    counts[cat] = entries.length;
  }
  return counts;
}
```

- [ ] **Step 4: Rodar testes**

```bash
npm test lib/memory/__tests__/vault.test.ts
```

Expected: todos os testes PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/memory/vault.ts lib/memory/__tests__/vault.test.ts
git commit -m "feat: add lib/memory/vault with CRUD and write queue"
```

---

## Chunk 2: Search e Session

---

### Task 4: lib/memory/search.ts — BM25 com minisearch

**Files:**
- Create: `lib/memory/search.ts`
- Create: `lib/memory/__tests__/search.test.ts`

- [ ] **Step 1: Escrever os testes**

```typescript
// lib/memory/__tests__/search.test.ts
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import path from "path";
import os from "os";
import type { VaultEntry } from "../types";

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "search-test-"));
  process.env.MEMORY_DIR_OVERRIDE = tmpDir;
});

afterEach(async () => {
  vi.resetModules(); // reseta _ms singleton entre testes
  delete process.env.MEMORY_DIR_OVERRIDE;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("search", () => {
  it("buildIndex não lança erros com vault vazio", async () => {
    const { buildIndex } = await import("../search");
    await expect(buildIndex()).resolves.not.toThrow();
  });

  it("search retorna resultados relevantes", async () => {
    const { updateIndex, search } = await import("../search");
    const entry: VaultEntry = {
      id: "1000",
      date: "2026-03-16T10:00",
      content: "Decidimos usar Server-Sent Events para streaming de respostas",
      tags: ["sse", "streaming"],
      agentId: "architect",
      category: "decisions",
    };
    await updateIndex(entry);
    const results = await search("server sent events streaming");
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].entry.id).toBe("1000");
  });

  it("search filtra por agentId", async () => {
    const { updateIndex, search } = await import("../search");
    const e1: VaultEntry = { id: "1", date: "2026-03-16T10:00", content: "typescript config", tags: [], agentId: "architect", category: "decisions" };
    const e2: VaultEntry = { id: "2", date: "2026-03-16T10:01", content: "typescript lessons", tags: [], agentId: "dev", category: "lessons" };
    await updateIndex(e1);
    await updateIndex(e2);
    const results = await search("typescript", { agentId: "architect" });
    expect(results.every((r) => r.entry.agentId === "architect")).toBe(true);
  });

  it("search filtra por category", async () => {
    const { updateIndex, search } = await import("../search");
    const e1: VaultEntry = { id: "10", date: "2026-03-16T10:00", content: "nextjs architecture decision", tags: [], agentId: "architect", category: "decisions" };
    const e2: VaultEntry = { id: "11", date: "2026-03-16T10:01", content: "nextjs lesson learned", tags: [], agentId: "architect", category: "lessons" };
    await updateIndex(e1);
    await updateIndex(e2);
    const results = await search("nextjs", { category: "decisions" });
    expect(results.every((r) => r.entry.category === "decisions")).toBe(true);
  });

  it("search retorna snippets não vazios", async () => {
    const { updateIndex, search } = await import("../search");
    await updateIndex({ id: "20", date: "2026-03-16T10:00", content: "usar cursor agent cli para comunicação", tags: [], agentId: "dev", category: "lessons" });
    const results = await search("cursor agent");
    expect(results[0].snippet.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Rodar para confirmar falha**

```bash
npm test lib/memory/__tests__/search.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implementar lib/memory/search.ts**

```typescript
// lib/memory/search.ts
import MiniSearch from "minisearch";
import fs from "fs";
import path from "path";
import type { VaultEntry, VaultCategory, SearchResult } from "./types";
import { readCategory } from "./vault";
import { VAULT_CATEGORIES } from "./types";

function memoryDir(): string {
  return process.env.MEMORY_DIR_OVERRIDE ?? path.resolve(process.cwd(), ".memory");
}

function vaultDir(): string {
  return path.join(memoryDir(), ".vault");
}

function indexPath(): string {
  return path.join(vaultDir(), "index.json");
}

// ─── MiniSearch Instance ────────────────────────────────────────────────────
let _ms: MiniSearch<VaultEntry> | null = null;

// Opções compartilhadas — usadas tanto no constructor quanto no loadJSON
// para garantir comportamento idêntico após restart do servidor.
const MS_OPTIONS = {
  fields: ["content", "tags"] as string[],
  storeFields: ["id", "date", "content", "tags", "agentId", "category"] as string[],
  searchOptions: {
    boost: { content: 2 },
    fuzzy: 0.2,
  },
};

function createMiniSearch(): MiniSearch<VaultEntry> {
  return new MiniSearch<VaultEntry>(MS_OPTIONS);
}

/** Lazy init: carrega de disco ou reconstrói do zero */
async function getInstance(): Promise<MiniSearch<VaultEntry>> {
  if (_ms) return _ms;

  const iPath = indexPath();
  if (fs.existsSync(iPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(iPath, "utf-8"));
      // Usar as mesmas options do constructor para comportamento consistente
      _ms = MiniSearch.loadJSON<VaultEntry>(JSON.stringify(raw), MS_OPTIONS);
      return _ms;
    } catch {
      // índice corrompido — reconstruir
    }
  }

  _ms = createMiniSearch();
  await buildIndex();
  return _ms;
}

function persistIndex(ms: MiniSearch<VaultEntry>): void {
  const dir = vaultDir();
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(indexPath(), JSON.stringify(ms), "utf-8");
}

// ─── Public API ─────────────────────────────────────────────────────────────

export async function buildIndex(): Promise<void> {
  const ms = _ms ?? createMiniSearch();
  _ms = ms;

  // Coletar todos os agentes
  const memDir = memoryDir();
  if (!fs.existsSync(memDir)) {
    persistIndex(ms);
    return;
  }

  const agentIds = fs
    .readdirSync(memDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("."))
    .map((d) => d.name);

  for (const agentId of agentIds) {
    for (const category of VAULT_CATEGORIES) {
      const entries = await readCategory(agentId, category);
      for (const entry of entries) {
        if (!ms.has(entry.id)) {
          ms.add(entry);
        }
      }
    }
  }

  persistIndex(ms);
}

/** Chamado internamente por vault.appendEntry — não chamar diretamente */
export async function updateIndex(entry: VaultEntry): Promise<void> {
  const ms = await getInstance();
  if (ms.has(entry.id)) {
    ms.replace(entry);
  } else {
    ms.add(entry);
  }
  persistIndex(ms);
}

export interface SearchOptions {
  agentId?: string;
  category?: VaultCategory;
  limit?: number;
}

export async function search(query: string, options: SearchOptions = {}): Promise<SearchResult[]> {
  if (!query.trim()) return [];
  const ms = await getInstance();

  const rawResults = ms.search(query, {
    filter: (result) => {
      if (options.agentId && result.agentId !== options.agentId) return false;
      if (options.category && result.category !== options.category) return false;
      return true;
    },
  });

  return rawResults
    .slice(0, options.limit ?? 10)
    .map((r) => {
      const content: string = r.content ?? "";
      const queryWords = query.toLowerCase().split(/\s+/);
      const idx = queryWords.reduce((best, word) => {
        const pos = content.toLowerCase().indexOf(word);
        return pos !== -1 && (best === -1 || pos < best) ? pos : best;
      }, -1);

      const start = Math.max(0, idx - 40);
      const snippet = content.slice(start, start + 120).trim();

      return {
        entry: {
          id: r.id,
          date: r.date,
          content: r.content,
          tags: r.tags,
          agentId: r.agentId,
          category: r.category,
        } as VaultEntry,
        score: r.score,
        snippet: snippet || content.slice(0, 120),
      };
    });
}
```

- [ ] **Step 4: Rodar testes**

```bash
npm test lib/memory/__tests__/search.test.ts
```

Expected: todos PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/memory/search.ts lib/memory/__tests__/search.test.ts
git commit -m "feat: add lib/memory/search with BM25 via minisearch"
```

---

### Task 5: lib/memory/session.ts — wake/sleep/checkpoint/recover

**Files:**
- Create: `lib/memory/session.ts`
- Create: `lib/memory/__tests__/session.test.ts`

- [ ] **Step 1: Escrever os testes**

```typescript
// lib/memory/__tests__/session.test.ts
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import path from "path";
import os from "os";
import type { ConversationMessage } from "../types";

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "session-test-"));
  process.env.MEMORY_DIR_OVERRIDE = tmpDir;
});

afterEach(async () => {
  vi.resetModules();
  delete process.env.MEMORY_DIR_OVERRIDE;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const msgs: ConversationMessage[] = [
  { role: "user", text: "Olá" },
  { role: "agent", text: "Olá! Como posso ajudar?" },
];

describe("session", () => {
  it("checkpoint salva e recover retorna mensagens se < 2h", async () => {
    const { checkpoint, recover } = await import("../session");
    await checkpoint("architect", msgs, "chat-123");
    const result = await recover("architect");
    expect(result).not.toBeNull();
    expect(result!.messages).toHaveLength(2);
    expect(result!.chatId).toBe("chat-123");
  });

  it("recover retorna null se > 2h", async () => {
    const { recover } = await import("../session");
    const dir = path.join(tmpDir, ".vault", "checkpoints");
    fs.mkdirSync(dir, { recursive: true });
    const stale = { agentId: "dev", savedAt: Date.now() - 3 * 60 * 60 * 1000, messages: msgs };
    fs.writeFileSync(path.join(dir, "dev.json"), JSON.stringify(stale));
    const result = await recover("dev");
    expect(result).toBeNull();
  });

  it("recover retorna null se não existe checkpoint", async () => {
    const { recover } = await import("../session");
    const result = await recover("nonexistent");
    expect(result).toBeNull();
  });

  it("sleep salva handoff em handoffs.md", async () => {
    const { sleep } = await import("../session");
    await sleep("pm", msgs, "- Decisão sobre sprint\n- Tarefa pendente: PRD");
    const { readCategory } = await import("../vault");
    const entries = await readCategory("pm", "handoffs");
    expect(entries.length).toBe(1);
    expect(entries[0].content).toContain("Decisão sobre sprint");
  });

  it("checkpoint sobrescreve checkpoint anterior", async () => {
    const { checkpoint, recover } = await import("../session");
    await checkpoint("analyst", msgs);
    const newMsgs: ConversationMessage[] = [...msgs, { role: "user", text: "Segunda mensagem" }];
    await checkpoint("analyst", newMsgs);
    const result = await recover("analyst");
    expect(result!.messages).toHaveLength(3);
  });
});
```

- [ ] **Step 2: Rodar para confirmar falha**

```bash
npm test lib/memory/__tests__/session.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implementar lib/memory/session.ts**

```typescript
// lib/memory/session.ts
import fs from "fs";
import path from "path";
import type { ConversationMessage, Checkpoint } from "./types";
import { appendEntry } from "./vault";

const TWO_HOURS_MS = 7_200_000;

function memoryDir(): string {
  return process.env.MEMORY_DIR_OVERRIDE ?? path.resolve(process.cwd(), ".memory");
}

function checkpointPath(agentId: string): string {
  return path.join(memoryDir(), ".vault", "checkpoints", `${agentId}.json`);
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export async function checkpoint(
  agentId: string,
  messages: ConversationMessage[],
  chatId?: string
): Promise<void> {
  const cp: Checkpoint = {
    agentId,
    savedAt: Date.now(),
    messages: messages.slice(-50), // últimas 50 mensagens
    chatId,
  };
  const filePath = checkpointPath(agentId);
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(cp, null, 2), "utf-8");
}

export async function recover(agentId: string): Promise<Checkpoint | null> {
  const filePath = checkpointPath(agentId);
  if (!fs.existsSync(filePath)) return null;

  try {
    const cp: Checkpoint = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    if (Date.now() - cp.savedAt < TWO_HOURS_MS) {
      return cp;
    }
    return null;
  } catch {
    return null;
  }
}

export async function sleep(
  agentId: string,
  messages: ConversationMessage[],
  summary: string
): Promise<void> {
  // Salvar handoff
  await appendEntry(agentId, "handoffs", summary);
  // Checkpoint final
  await checkpoint(agentId, messages);
}
```

- [ ] **Step 4: Rodar testes**

```bash
npm test lib/memory/__tests__/session.test.ts
```

Expected: todos PASS.

- [ ] **Step 5: Rodar todos os testes até agora**

```bash
npm test
```

Expected: todos PASS.

- [ ] **Step 6: Commit**

```bash
git add lib/memory/session.ts lib/memory/__tests__/session.test.ts
git commit -m "feat: add lib/memory/session with wake/sleep/checkpoint/recover"
```

---

## Chunk 3: Inject e Migrate

---

### Task 6: lib/memory/inject.ts — Context builder BM25-ranked

**Files:**
- Create: `lib/memory/inject.ts`
- Create: `lib/memory/__tests__/inject.test.ts`

- [ ] **Step 1: Escrever os testes**

```typescript
// lib/memory/__tests__/inject.test.ts
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import path from "path";
import os from "os";

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "inject-test-"));
  process.env.MEMORY_DIR_OVERRIDE = tmpDir;
  // Criar _project.md mínimo
  fs.writeFileSync(path.join(tmpDir, "_project.md"), "# Project\nStack: Next.js");
});

afterEach(async () => {
  vi.resetModules();
  delete process.env.MEMORY_DIR_OVERRIDE;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("inject", () => {
  it("buildContext inclui projectContext", async () => {
    const { buildContext } = await import("../inject");
    const ctx = await buildContext("dev", "como funciona o streaming?");
    expect(ctx.projectContext).toContain("Next.js");
  });

  it("buildContext inclui decisões relevantes via BM25", async () => {
    const { buildContext } = await import("../inject");
    const { appendEntry } = await import("../vault");
    await appendEntry("dev", "decisions", "Usar SSE para streaming de respostas em tempo real");
    const ctx = await buildContext("dev", "streaming SSE");
    expect(ctx.decisions.length).toBeGreaterThan(0);
  });

  it("buildTextBlock gera bloco MEMORY CONTEXT", async () => {
    const { buildContext, buildTextBlock } = await import("../inject");
    const ctx = await buildContext("dev", "qualquer coisa");
    const block = buildTextBlock(ctx);
    expect(block).toContain("MEMORY CONTEXT");
    expect(block).toContain("Project:");
  });

  it("tokenEstimate é proporcional ao conteúdo", async () => {
    const { buildContext } = await import("../inject");
    const ctx = await buildContext("dev", "test");
    expect(ctx.tokenEstimate).toBeGreaterThan(0);
  });

  it("buildContext com recovering=true inclui snapshot no bloco", async () => {
    const { buildContext, buildTextBlock } = await import("../inject");
    const ctx = await buildContext("dev", "retomando", {
      recovering: true,
      recoverySnapshot: [{ role: "user", text: "mensagem anterior" }],
    });
    const block = buildTextBlock(ctx);
    expect(block).toContain("Recovering previous session");
  });
});
```

- [ ] **Step 2: Rodar para confirmar falha**

```bash
npm test lib/memory/__tests__/inject.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implementar lib/memory/inject.ts**

```typescript
// lib/memory/inject.ts
import fs from "fs";
import path from "path";
import type { InjectContext, ConversationMessage } from "./types";
import { readCategory } from "./vault";
import { search } from "./search";

const TOKEN_BUDGET = 2000;

function memoryDir(): string {
  return process.env.MEMORY_DIR_OVERRIDE ?? path.resolve(process.cwd(), ".memory");
}

function projectPath(): string {
  return path.join(memoryDir(), "_project.md");
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

interface BuildOptions {
  recovering?: boolean;
  recoverySnapshot?: ConversationMessage[];
}

export async function buildContext(
  agentId: string,
  command: string,
  options: BuildOptions = {}
): Promise<InjectContext> {
  // 1. Projeto global
  const projectContext = fs.existsSync(projectPath())
    ? fs.readFileSync(projectPath(), "utf-8")
    : "";

  // 2. Último handoff
  const handoffs = await readCategory(agentId, "handoffs");
  const handoff = handoffs[0]?.content;

  // 3. Decisões relevantes por BM25
  const decisions = await search(command, { agentId, category: "decisions", limit: 3 });

  // 4. Lições relevantes por BM25
  const lessons = await search(command, { agentId, category: "lessons", limit: 2 });

  // 5. Tarefas abertas
  const taskEntries = await readCategory(agentId, "tasks");
  const tasks = taskEntries
    .flatMap((e) => e.content.split("\n"))
    .filter((line) => line.includes("[ ]"))
    .map((line) => line.trim());

  // 6. Estimar tokens e cortar se necessário
  let tokenEstimate = estimateTokens(projectContext);
  let finalDecisions = decisions;
  let finalLessons = lessons;
  let finalHandoff: string | undefined = handoff;

  // Corte na ordem: lessons → decisions → handoff (handoff é o mais valioso)
  tokenEstimate += lessons.reduce((s, r) => s + estimateTokens(r.snippet), 0);
  tokenEstimate += decisions.reduce((s, r) => s + estimateTokens(r.snippet), 0);
  if (handoff) tokenEstimate += estimateTokens(handoff);
  tokenEstimate += tasks.reduce((s, t) => s + estimateTokens(t), 0);

  if (tokenEstimate > TOKEN_BUDGET) {
    finalLessons = [];
    tokenEstimate -= lessons.reduce((s, r) => s + estimateTokens(r.snippet), 0);
  }
  if (tokenEstimate > TOKEN_BUDGET) {
    finalDecisions = [];
    tokenEstimate -= decisions.reduce((s, r) => s + estimateTokens(r.snippet), 0);
  }
  if (tokenEstimate > TOKEN_BUDGET) {
    finalHandoff = undefined;
  }

  return {
    projectContext,
    handoff: finalHandoff,
    decisions: finalDecisions,
    lessons: finalLessons,
    tasks,
    tokenEstimate,
    recovering: options.recovering,
    recoverySnapshot: options.recoverySnapshot,
  };
}

export function buildTextBlock(ctx: InjectContext): string {
  const lines: string[] = ["---", "MEMORY CONTEXT"];

  lines.push(`\nProject:\n${ctx.projectContext.trim()}`);

  if (ctx.handoff) {
    lines.push(`\nLast Session:\n${ctx.handoff.trim()}`);
  }

  if (ctx.decisions.length > 0) {
    lines.push("\nRelevant Decisions:");
    ctx.decisions.forEach((r) => lines.push(`- ${r.snippet}`));
  }

  if (ctx.lessons.length > 0) {
    lines.push("\nRelevant Lessons:");
    ctx.lessons.forEach((r) => lines.push(`- ${r.snippet}`));
  }

  if (ctx.tasks.length > 0) {
    lines.push("\nOpen Tasks:");
    ctx.tasks.forEach((t) => lines.push(t));
  }

  if (ctx.recovering && ctx.recoverySnapshot) {
    const recent = ctx.recoverySnapshot
      .slice(-3)
      .map((m) => `[${m.role}]: ${m.text.slice(0, 100)}`)
      .join("\n");
    lines.push(`\nRecovering previous session:\n${recent}`);
  }

  lines.push("---");
  return lines.join("\n");
}
```

- [ ] **Step 4: Rodar testes**

```bash
npm test lib/memory/__tests__/inject.test.ts
```

Expected: todos PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/memory/inject.ts lib/memory/__tests__/inject.test.ts
git commit -m "feat: add lib/memory/inject with BM25-ranked context builder"
```

---

### Task 7: lib/memory/migrate.ts — migração idempotente

**Files:**
- Create: `lib/memory/migrate.ts`
- Create: `lib/memory/__tests__/migrate.test.ts`

- [ ] **Step 1: Escrever os testes**

```typescript
// lib/memory/__tests__/migrate.test.ts
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import path from "path";
import os from "os";

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "migrate-test-"));
  process.env.MEMORY_DIR_OVERRIDE = tmpDir;
});

afterEach(async () => {
  vi.resetModules();
  delete process.env.MEMORY_DIR_OVERRIDE;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function writeAgentMd(agentId: string, content: string): void {
  fs.writeFileSync(path.join(tmpDir, `${agentId}.md`), content, "utf-8");
}

describe("migrate", () => {
  it("migra seções de .md flat para categorias corretas", async () => {
    writeAgentMd("architect", `# Memory Bank: architect

## Decisões Técnicas
Usar SSE para streaming

## Notas de Sessão
Sessão produtiva hoje
`);
    const { migrateAll } = await import("../migrate");
    const result = await migrateAll();
    expect(result.migrated).toContain("architect");

    const { readCategory } = await import("../vault");
    const decisions = await readCategory("architect", "decisions");
    const lessons = await readCategory("architect", "lessons");
    expect(decisions.length).toBeGreaterThan(0);
    expect(lessons.length).toBeGreaterThan(0);
  });

  it("cria arquivo .bak após migração", async () => {
    writeAgentMd("dev", "# Memory\n## Notas de Sessão\nAlguma nota");
    const { migrateAll } = await import("../migrate");
    await migrateAll();
    expect(fs.existsSync(path.join(tmpDir, "dev.md.bak"))).toBe(true);
  });

  it("idempotência: pula agente com .bak existente", async () => {
    writeAgentMd("pm", "# Memory\n## Decisões Técnicas\nDecisão X");
    fs.writeFileSync(path.join(tmpDir, "pm.md.bak"), "backup");
    const { migrateAll } = await import("../migrate");
    const result = await migrateAll();
    expect(result.skipped).toContain("pm");
    expect(result.migrated).not.toContain("pm");
  });

  it("idempotência: pula agente com vault directory existente", async () => {
    writeAgentMd("analyst", "# Memory\n## Notas de Sessão\nNota Y");
    fs.mkdirSync(path.join(tmpDir, "analyst"), { recursive: true });
    const { migrateAll } = await import("../migrate");
    const result = await migrateAll();
    expect(result.skipped).toContain("analyst");
  });

  it("pula arquivos que não são agentes (_, .vault)", async () => {
    fs.writeFileSync(path.join(tmpDir, "_project.md"), "# Project");
    const { migrateAll } = await import("../migrate");
    const result = await migrateAll();
    expect(result.migrated).not.toContain("_project");
    expect(result.skipped).not.toContain("_project");
  });
});
```

- [ ] **Step 2: Rodar para confirmar falha**

```bash
npm test lib/memory/__tests__/migrate.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implementar lib/memory/migrate.ts**

```typescript
// lib/memory/migrate.ts
import fs from "fs";
import path from "path";
import type { VaultCategory } from "./types";
import { appendEntry } from "./vault";

function memoryDir(): string {
  return process.env.MEMORY_DIR_OVERRIDE ?? path.resolve(process.cwd(), ".memory");
}

const SECTION_MAP: Record<string, VaultCategory> = {
  "decisões técnicas": "decisions",
  "notas de sessão": "lessons",
  "contexto de projeto": "lessons",
  "preferências do utilizador": "lessons",
  "preferências do usuário": "lessons",
  "findings": "lessons",
  "notes": "lessons",
};

function classifySection(header: string): VaultCategory {
  const normalized = header.toLowerCase().trim();
  return SECTION_MAP[normalized] ?? "lessons";
}

interface MigrateResult {
  migrated: string[];
  skipped: string[];
}

export async function migrateAll(): Promise<MigrateResult> {
  const dir = memoryDir();
  const result: MigrateResult = { migrated: [], skipped: [] };

  if (!fs.existsSync(dir)) return result;

  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".md") && !f.startsWith("_") && !f.startsWith("."));

  for (const file of files) {
    const agentId = file.replace(/\.md$/, "");
    const bakPath = path.join(dir, `${agentId}.md.bak`);
    const vaultPath = path.join(dir, agentId);

    // Idempotência dupla: .bak existente OU diretório vault já criado
    if (fs.existsSync(bakPath) || fs.existsSync(vaultPath)) {
      result.skipped.push(agentId);
      continue;
    }

    const content = fs.readFileSync(path.join(dir, file), "utf-8");

    // Quebrar em seções pelo padrão ## Título
    const sections = content.split(/^## /m).slice(1); // slice(1) descarta o header do arquivo

    for (const section of sections) {
      const lines = section.split("\n");
      const header = lines[0].trim();
      const body = lines.slice(1).join("\n").trim();
      if (!body) continue;

      const category = classifySection(header);
      await appendEntry(agentId, category, body);
    }

    // Renomear para .bak
    fs.renameSync(path.join(dir, file), bakPath);
    result.migrated.push(agentId);
  }

  return result;
}
```

- [ ] **Step 4: Rodar testes**

```bash
npm test lib/memory/__tests__/migrate.test.ts
```

Expected: todos PASS.

- [ ] **Step 5: Rodar todos os testes**

```bash
npm test
```

Expected: todos PASS.

- [ ] **Step 6: Commit**

```bash
git add lib/memory/migrate.ts lib/memory/__tests__/migrate.test.ts
git commit -m "feat: add lib/memory/migrate with idempotent flat-to-vault migration"
```

---

## Chunk 4: API Routes

---

### Task 8: Rotas /api/memory/vault e /api/memory/search

**Files:**
- Create: `app/api/memory/vault/route.ts`
- Create: `app/api/memory/search/route.ts`

- [ ] **Step 1: Implementar app/api/memory/vault/route.ts**

```typescript
// app/api/memory/vault/route.ts
import { NextRequest, NextResponse } from "next/server";
import { readCategory, appendEntry, updateEntry, deleteEntry } from "@/lib/memory/vault";
import type { VaultCategory } from "@/lib/memory/types";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const agentId = searchParams.get("agentId");
  const category = searchParams.get("category") as VaultCategory | null;

  if (!agentId || !category) {
    return NextResponse.json({ error: "agentId e category são obrigatórios" }, { status: 400 });
  }

  try {
    const entries = await readCategory(agentId, category);
    return NextResponse.json({ entries });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { agentId, category, content, tags } = body;

  if (!agentId || !category || !content) {
    return NextResponse.json({ error: "agentId, category e content são obrigatórios" }, { status: 400 });
  }

  try {
    const entry = await appendEntry(agentId, category as VaultCategory, content, tags);
    return NextResponse.json({ entry });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const body = await req.json();
  const { agentId, category, id, content } = body;

  if (!agentId || !category || !id || !content) {
    return NextResponse.json({ error: "agentId, category, id e content são obrigatórios" }, { status: 400 });
  }

  try {
    await updateEntry(agentId, category as VaultCategory, id, content);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const body = await req.json();
  const { agentId, category, id } = body;

  if (!agentId || !category || !id) {
    return NextResponse.json({ error: "agentId, category e id são obrigatórios" }, { status: 400 });
  }

  try {
    await deleteEntry(agentId, category as VaultCategory, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
```

- [ ] **Step 2: Implementar app/api/memory/search/route.ts**

```typescript
// app/api/memory/search/route.ts
import { NextRequest, NextResponse } from "next/server";
import { search } from "@/lib/memory/search";
import type { VaultCategory } from "@/lib/memory/types";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const q = searchParams.get("q") ?? "";
  const agentId = searchParams.get("agentId") ?? undefined;
  const category = (searchParams.get("category") as VaultCategory) ?? undefined;
  const limit = searchParams.get("limit") ? Number(searchParams.get("limit")) : 10;

  if (!q.trim()) {
    return NextResponse.json({ results: [] });
  }

  try {
    const results = await search(q, { agentId, category, limit });
    return NextResponse.json({ results });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
```

- [ ] **Step 3: Verificar build**

```bash
npm run build
```

Expected: build passa sem erros de tipo.

- [ ] **Step 4: Commit**

```bash
git add app/api/memory/vault/route.ts app/api/memory/search/route.ts
git commit -m "feat: add /api/memory/vault and /api/memory/search routes"
```

---

### Task 9: Rotas /api/memory/checkpoint e /api/memory/migrate

**Files:**
- Create: `app/api/memory/checkpoint/route.ts`
- Create: `app/api/memory/migrate/route.ts`

- [ ] **Step 1: Implementar app/api/memory/checkpoint/route.ts**

```typescript
// app/api/memory/checkpoint/route.ts
import { NextRequest, NextResponse } from "next/server";
import { checkpoint, recover } from "@/lib/memory/session";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { agentId, messages, chatId } = body;

  if (!agentId || !messages) {
    return NextResponse.json({ error: "agentId e messages são obrigatórios" }, { status: 400 });
  }

  try {
    await checkpoint(agentId, messages, chatId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const agentId = searchParams.get("agentId");

  if (!agentId) {
    return NextResponse.json({ error: "agentId é obrigatório" }, { status: 400 });
  }

  try {
    const cp = await recover(agentId);
    return NextResponse.json({ checkpoint: cp });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
```

- [ ] **Step 2: Implementar app/api/memory/migrate/route.ts**

```typescript
// app/api/memory/migrate/route.ts
import { NextResponse } from "next/server";
import { migrateAll } from "@/lib/memory/migrate";

export async function POST() {
  try {
    const result = await migrateAll();
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
```

- [ ] **Step 3: Verificar build**

```bash
npm run build
```

Expected: build passa.

- [ ] **Step 4: Commit**

```bash
git add app/api/memory/checkpoint/route.ts app/api/memory/migrate/route.ts
git commit -m "feat: add /api/memory/checkpoint and /api/memory/migrate routes"
```

---

## Chunk 5: UI — Memory Dashboard

---

### Task 10: TopBar + Layout — botão 🧠 e estado do modal

**Files:**
- Modify: `components/TopBar.tsx`
- Modify: `components/Layout.tsx`

**Antes de modificar, leia os arquivos:** `components/TopBar.tsx` e `components/Layout.tsx`.

- [ ] **Step 1: Adicionar prop onOpenVault em TopBar.tsx**

Em `TopBar.tsx`, localizar a interface de props (provavelmente `interface TopBarProps` ou o tipo dos parâmetros da função). Adicionar:
```typescript
onOpenVault?: () => void;
```

No JSX do TopBar, adicionar o botão 🧠 ao lado dos controles de som (próximo ao relógio):
```tsx
{onOpenVault && (
  <button
    className="topbar-btn"
    onClick={onOpenVault}
    title="Memory Vault"
    aria-label="Abrir Memory Vault"
  >
    🧠
  </button>
)}
```

- [ ] **Step 2: Adicionar vaultOpen state em Layout.tsx e passar prop**

Em `Layout.tsx`:
1. Adicionar `useState` ao import existente de React (não criar novo import):
   ```typescript
   // Antes (exemplo):
   import { createContext, useContext } from "react";
   // Depois:
   import { createContext, useContext, useState } from "react";
   ```
2. Dentro do componente, adicionar: `const [vaultOpen, setVaultOpen] = useState(false);`
3. Passar para TopBar: `<TopBar ... onOpenVault={() => setVaultOpen(true)} />`
4. Adicionar import do MemoryVault: `import { MemoryVault } from "./MemoryVault";`
5. Adicionar no JSX (antes do fechamento do root element):
```tsx
{vaultOpen && <MemoryVault onClose={() => setVaultOpen(false)} />}
```

- [ ] **Step 3: Verificar lint**

```bash
npm run lint
```

Expected: sem erros. (Build pode falhar por MemoryVault não existir ainda — isso é esperado até a Task 11.)

- [ ] **Step 4: Commit (parcial — MemoryVault virá a seguir)**

```bash
git add components/TopBar.tsx components/Layout.tsx
git commit -m "feat: add Memory Vault button to TopBar and vaultOpen state in Layout"
```

---

### Task 11: components/MemoryVault.tsx — Modal fullscreen

**Files:**
- Create: `components/MemoryVault.tsx`

- [ ] **Step 1: Implementar MemoryVault.tsx**

```tsx
// components/MemoryVault.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import type { VaultEntry, VaultCategory, SearchResult } from "@/lib/memory/types";
import { useAgentsContext } from "./AgentsProvider";

// VAULT_CATEGORIES duplicado aqui (não importar de lib/memory/ em client components —
// lib/memory/types.ts pode futuramente receber imports de Node.js)
const VAULT_CATEGORIES: VaultCategory[] = [
  "decisions", "lessons", "tasks", "projects", "handoffs",
];

interface MemoryVaultProps {
  onClose: () => void;
}

export function MemoryVault({ onClose }: MemoryVaultProps) {
  const agents = useAgentsContext();
  const [selectedAgent, setSelectedAgent] = useState<string | null>(agents[0]?.id ?? null);
  const [selectedCategory, setSelectedCategory] = useState<VaultCategory>("decisions");
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [counts, setCounts] = useState<Record<VaultCategory, number>>({
    decisions: 0, lessons: 0, tasks: 0, projects: 0, handoffs: 0,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [newContent, setNewContent] = useState("");
  const [newTags, setNewTags] = useState("");
  const [showNewForm, setShowNewForm] = useState(false);
  const [loading, setLoading] = useState(false);

  // Carregar entradas e contagens
  const loadEntries = useCallback(async () => {
    if (!selectedAgent) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/memory/vault?agentId=${selectedAgent}&category=${selectedCategory}`);
      const data = await res.json();
      setEntries(data.entries ?? []);

      // Carregar contagens para todas as categorias
      const countsData: Record<VaultCategory, number> = {
        decisions: 0, lessons: 0, tasks: 0, projects: 0, handoffs: 0,
      };
      await Promise.all(
        VAULT_CATEGORIES.map(async (cat) => {
          const r = await fetch(`/api/memory/vault?agentId=${selectedAgent}&category=${cat}`);
          const d = await r.json();
          countsData[cat] = (d.entries ?? []).length;
        })
      );
      setCounts(countsData);
    } catch { /* ignore */ }
    setLoading(false);
  }, [selectedAgent, selectedCategory]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  // Busca BM25
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    const t = setTimeout(async () => {
      const params = new URLSearchParams({ q: searchQuery, limit: "15" });
      const res = await fetch(`/api/memory/search?${params}`);
      const data = await res.json();
      setSearchResults(data.results ?? []);
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const handleDelete = async (id: string) => {
    if (!selectedAgent) return;
    await fetch("/api/memory/vault", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentId: selectedAgent, category: selectedCategory, id }),
    });
    loadEntries();
  };

  const handleSaveEdit = async (id: string) => {
    if (!selectedAgent) return;
    await fetch("/api/memory/vault", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentId: selectedAgent, category: selectedCategory, id, content: editContent }),
    });
    setEditingId(null);
    loadEntries();
  };

  const handleNewEntry = async () => {
    if (!selectedAgent || !newContent.trim()) return;
    const tags = newTags.split(",").map((t) => t.trim()).filter(Boolean);
    await fetch("/api/memory/vault", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentId: selectedAgent, category: selectedCategory, content: newContent, tags }),
    });
    setNewContent("");
    setNewTags("");
    setShowNewForm(false);
    loadEntries();
  };

  const displayedEntries = searchResults
    ? searchResults.map((r) => r.entry)
    : entries;

  return (
    <div className="memory-vault-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="memory-vault-modal">
        {/* Header */}
        <div className="memory-vault-header">
          <span className="memory-vault-title">🧠 MEMORY VAULT</span>
          <input
            className="memory-vault-search"
            placeholder="busca BM25..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button className="memory-vault-close" onClick={onClose}>✕</button>
        </div>

        <div className="memory-vault-body">
          {/* Sidebar: agentes + categorias */}
          <div className="memory-vault-sidebar">
            <div className="memory-vault-section-label">AGENTS</div>
            {agents.map((a) => (
              <button
                key={a.id}
                className={`memory-vault-agent-btn ${selectedAgent === a.id ? "active" : ""}`}
                onClick={() => { setSelectedAgent(a.id); setSearchQuery(""); setSearchResults(null); }}
              >
                {a.displayName}
              </button>
            ))}
            <div className="memory-vault-section-label" style={{ marginTop: "1rem" }}>CATEGORIES</div>
            {VAULT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                className={`memory-vault-cat-btn ${selectedCategory === cat ? "active" : ""}`}
                onClick={() => { setSelectedCategory(cat); setSearchQuery(""); setSearchResults(null); }}
              >
                {cat} <span className="memory-vault-count">{counts[cat]}</span>
              </button>
            ))}
          </div>

          {/* Content */}
          <div className="memory-vault-content">
            {!searchResults && (
              <div className="memory-vault-breadcrumb">
                {selectedAgent?.toUpperCase()} &gt; {selectedCategory}
              </div>
            )}
            {searchResults && (
              <div className="memory-vault-breadcrumb">
                Resultados para "{searchQuery}" ({searchResults.length})
              </div>
            )}

            {!showNewForm && !searchResults && (
              <button className="memory-vault-new-btn" onClick={() => setShowNewForm(true)}>
                + Nova entrada
              </button>
            )}

            {showNewForm && (
              <div className="memory-vault-new-form">
                <textarea
                  className="memory-vault-textarea"
                  placeholder="Conteúdo da entrada..."
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  rows={4}
                />
                <input
                  className="memory-vault-tags-input"
                  placeholder="tags (vírgula separadas)"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                />
                <div className="memory-vault-form-actions">
                  <button className="memory-vault-save-btn" onClick={handleNewEntry}>Salvar</button>
                  <button className="memory-vault-cancel-btn" onClick={() => setShowNewForm(false)}>Cancelar</button>
                </div>
              </div>
            )}

            {loading && <div className="memory-vault-loading">Carregando...</div>}

            {displayedEntries.map((entry) => (
              <div key={entry.id} className="memory-vault-entry">
                <div className="memory-vault-entry-meta">
                  <span className="memory-vault-entry-date">{entry.date}</span>
                  {entry.tags.map((t) => (
                    <span key={t} className="memory-vault-tag">#{t}</span>
                  ))}
                  {searchResults && (
                    <span className="memory-vault-entry-origin">
                      {entry.agentId} · {entry.category}
                    </span>
                  )}
                </div>
                {editingId === entry.id ? (
                  <div>
                    <textarea
                      className="memory-vault-textarea"
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      rows={4}
                    />
                    <div className="memory-vault-form-actions">
                      <button className="memory-vault-save-btn" onClick={() => handleSaveEdit(entry.id)}>Salvar</button>
                      <button className="memory-vault-cancel-btn" onClick={() => setEditingId(null)}>Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="memory-vault-entry-content">{entry.content}</div>
                    <div className="memory-vault-entry-actions">
                      <button onClick={() => { setEditingId(entry.id); setEditContent(entry.content); }}>editar</button>
                      <button onClick={() => handleDelete(entry.id)}>deletar</button>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {displayedEntries.length === 0 && !loading && (
              <div className="memory-vault-empty">Nenhuma entrada encontrada.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Adicionar estilos em app/globals.css**

Adicionar ao final de `app/globals.css`:

```css
/* ─── Memory Vault Modal ─────────────────────────────── */
.memory-vault-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  z-index: 9000;
  display: flex;
  align-items: center;
  justify-content: center;
}

.memory-vault-modal {
  background: var(--panel-bg, #0d1117);
  border: 2px solid var(--accent, #e94560);
  width: 90vw;
  max-width: 1100px;
  height: 80vh;
  display: flex;
  flex-direction: column;
  font-family: var(--font-pixel, monospace);
  color: var(--text-primary, #e0e0e0);
}

.memory-vault-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border-bottom: 1px solid var(--border, #2a3040);
  background: var(--header-bg, #0a0e14);
}

.memory-vault-title { font-size: 1.1rem; flex: 0 0 auto; }

.memory-vault-search {
  flex: 1;
  background: var(--input-bg, #1a2030);
  border: 1px solid var(--border, #2a3040);
  color: var(--text-primary, #e0e0e0);
  padding: 0.25rem 0.5rem;
  font-family: inherit;
  font-size: 0.85rem;
}

.memory-vault-close {
  background: none;
  border: none;
  color: var(--text-secondary, #888);
  cursor: pointer;
  font-size: 1rem;
  padding: 0.25rem;
}
.memory-vault-close:hover { color: var(--accent, #e94560); }

.memory-vault-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.memory-vault-sidebar {
  width: 180px;
  flex: 0 0 180px;
  border-right: 1px solid var(--border, #2a3040);
  padding: 0.5rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.memory-vault-section-label {
  font-size: 0.65rem;
  color: var(--text-dim, #555);
  padding: 0.25rem 0;
  letter-spacing: 0.05em;
}

.memory-vault-agent-btn,
.memory-vault-cat-btn {
  background: none;
  border: 1px solid transparent;
  color: var(--text-secondary, #aaa);
  text-align: left;
  cursor: pointer;
  padding: 0.2rem 0.4rem;
  font-family: inherit;
  font-size: 0.8rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.memory-vault-agent-btn:hover,
.memory-vault-cat-btn:hover { border-color: var(--border, #2a3040); color: var(--text-primary, #e0e0e0); }
.memory-vault-agent-btn.active,
.memory-vault-cat-btn.active {
  border-color: var(--accent, #e94560);
  color: var(--accent, #e94560);
}

.memory-vault-count {
  font-size: 0.65rem;
  color: var(--text-dim, #555);
  background: var(--badge-bg, #1a2030);
  padding: 0 0.3rem;
}

.memory-vault-content {
  flex: 1;
  padding: 0.75rem 1rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.memory-vault-breadcrumb {
  font-size: 0.75rem;
  color: var(--text-dim, #555);
  margin-bottom: 0.25rem;
}

.memory-vault-new-btn {
  background: none;
  border: 1px dashed var(--border, #2a3040);
  color: var(--accent-green, #00ff88);
  cursor: pointer;
  padding: 0.3rem 0.6rem;
  font-family: inherit;
  font-size: 0.8rem;
  align-self: flex-start;
}
.memory-vault-new-btn:hover { border-color: var(--accent-green, #00ff88); }

.memory-vault-new-form {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.5rem;
  border: 1px solid var(--border, #2a3040);
  background: var(--input-bg, #1a2030);
}

.memory-vault-textarea {
  background: var(--input-bg, #1a2030);
  border: 1px solid var(--border, #2a3040);
  color: var(--text-primary, #e0e0e0);
  font-family: inherit;
  font-size: 0.8rem;
  padding: 0.4rem;
  resize: vertical;
  width: 100%;
  box-sizing: border-box;
}

.memory-vault-tags-input {
  background: var(--input-bg, #1a2030);
  border: 1px solid var(--border, #2a3040);
  color: var(--text-secondary, #aaa);
  font-family: inherit;
  font-size: 0.75rem;
  padding: 0.3rem;
}

.memory-vault-form-actions { display: flex; gap: 0.5rem; }

.memory-vault-save-btn {
  background: var(--accent, #e94560);
  border: none;
  color: #fff;
  cursor: pointer;
  padding: 0.25rem 0.75rem;
  font-family: inherit;
  font-size: 0.8rem;
}

.memory-vault-cancel-btn {
  background: none;
  border: 1px solid var(--border, #2a3040);
  color: var(--text-secondary, #aaa);
  cursor: pointer;
  padding: 0.25rem 0.75rem;
  font-family: inherit;
  font-size: 0.8rem;
}

.memory-vault-entry {
  border: 1px solid var(--border, #2a3040);
  padding: 0.5rem 0.75rem;
  background: var(--entry-bg, #0a0e14);
}

.memory-vault-entry-meta {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  margin-bottom: 0.3rem;
  flex-wrap: wrap;
}

.memory-vault-entry-date { font-size: 0.7rem; color: var(--text-dim, #555); }
.memory-vault-tag { font-size: 0.65rem; color: var(--accent-green, #00ff88); }
.memory-vault-entry-origin { font-size: 0.65rem; color: var(--text-dim, #555); margin-left: auto; }

.memory-vault-entry-content {
  font-size: 0.8rem;
  color: var(--text-secondary, #ccc);
  white-space: pre-wrap;
  word-break: break-word;
}

.memory-vault-entry-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.3rem;
}
.memory-vault-entry-actions button {
  background: none;
  border: none;
  color: var(--text-dim, #555);
  cursor: pointer;
  font-family: inherit;
  font-size: 0.7rem;
  padding: 0;
}
.memory-vault-entry-actions button:hover { color: var(--accent, #e94560); }

.memory-vault-loading { color: var(--text-dim, #555); font-size: 0.8rem; }
.memory-vault-empty { color: var(--text-dim, #555); font-size: 0.8rem; text-align: center; padding: 2rem; }
```

- [ ] **Step 3: Verificar build**

```bash
npm run build
```

Expected: build passa.

- [ ] **Step 4: Commit**

```bash
git add components/MemoryVault.tsx app/globals.css
git commit -m "feat: add MemoryVault modal with BM25 search and inline editing"
```

---

## Chunk 6: Integração — MainContent, SpeechBubble, agents/command

---

### Task 12: SpeechBubbleOverlay + MainContent — sleep e checkpoint

**Files:**
- Modify: `components/SpeechBubbleOverlay.tsx`
- Modify: `components/MainContent.tsx`

**Leia os arquivos antes de modificar.**

- [ ] **Step 1: Adicionar onCloseWithHandoff em SpeechBubbleOverlay.tsx**

Na interface `SpeechBubbleOverlayProps`, adicionar como prop **obrigatória** (há apenas um consumidor — `MainContent.tsx` — então não quebra nada):
```typescript
onCloseWithHandoff: (agentId: string) => void;
```

Localizar o botão de fechar (×) no JSX de cada bubble. Atualmente deve chamar `onDismiss`. Substituir para chamar `onCloseWithHandoff`:
```tsx
// Antes (aproximadamente):
onClick={() => onDismiss(agentId)}

// Depois:
onClick={() => onCloseWithHandoff(agentId)}
```

Na renderização do chat thread, filtrar mensagens internas:
```tsx
// Localizar onde conversations.get(agentId) é mapeado para renderizar mensagens
// Adicionar filtro:
const visibleMessages = (conversations.get(agentId) ?? []).filter(
  (msg) => !msg.internal
);
// Usar visibleMessages no lugar de conversations.get(agentId)
```

- [ ] **Step 2: Adicionar onCloseWithHandoff em MainContent.tsx**

Adicionar refs para rastrear agentIds com bubbles abertas e checkpoints pendentes de recover:
```typescript
const openBubbleIds = useRef<Set<string>>(new Set());

// Tipo local para evitar importar lib/memory/types em client component
interface RecoverData {
  messages: ConversationMessage[];
  chatId?: string;
}
const pendingRecoverRef = useRef<Map<string, RecoverData>>(new Map());
```

Atualizar `openEmptyBubble` e `reopenBubble` para registrar agentId:
```typescript
openBubbleIds.current.add(agentId);
```

Atualizar `dismissResponse` para remover agentId:
```typescript
openBubbleIds.current.delete(agentId);
```

Implementar `handleCloseWithHandoff`:
```typescript
const handleCloseWithHandoff = useCallback(async (agentId: string) => {
  const msgs = conversationsRef.current.get(agentId) ?? [];

  if (msgs.filter((m) => !m.internal).length >= 3) {
    try {
      // Enviar comando silencioso para gerar resumo de handoff
      const res = await fetch("/api/agents/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId,
          command: "__internal:handoff-summary__",
          internalCommand: true,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.summary) {
          // Salvar handoff no vault
          await fetch("/api/memory/vault", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              agentId,
              category: "handoffs",
              content: data.summary,
            }),
          });
        }
      }
    } catch { /* não bloquear o fechamento */ }
  }

  // Checkpoint final — filtrar mensagens internas antes de persistir
  const visibleMsgs = msgs.filter((m) => !m.internal);
  await fetch("/api/memory/checkpoint", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agentId, messages: visibleMsgs }),
  }).catch(() => {});

  dismissResponse(agentId);
  openBubbleIds.current.delete(agentId);
}, [dismissResponse]);
```

Passar `onCloseWithHandoff={handleCloseWithHandoff}` para `<SpeechBubbleOverlay>`.

- [ ] **Step 3: Adicionar checkpoint no autoSave (30s)**

Localizar o `useEffect` do autoSave (30s). Após o fetch de save-conversations, adicionar:
```typescript
// Checkpoint para cada bubble aberta
for (const agentId of openBubbleIds.current) {
  const msgs = conversationsRef.current.get(agentId) ?? [];
  if (msgs.length > 0) {
    fetch("/api/memory/checkpoint", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentId, messages: msgs }),
    }).catch(() => {});
  }
}
```

- [ ] **Step 4: Estender handleBeforeUnload com checkpoint de emergência**

Localizar o `useEffect` do `handleBeforeUnload`. Após o sendBeacon de save-conversations, adicionar:
```typescript
// Checkpoint de emergência para todas as bubbles abertas
for (const agentId of openBubbleIds.current) {
  const msgs = conversationsRef.current.get(agentId) ?? [];
  if (msgs.length > 0) {
    navigator.sendBeacon(
      "/api/memory/checkpoint",
      new Blob(
        [JSON.stringify({ agentId, messages: msgs })],
        { type: "application/json" }
      )
    );
  }
}
```

- [ ] **Step 5: Adicionar recover ao abrir bubble**

Localizar `openEmptyBubble` (ou função similar que abre bubble vazia para um agente que tem chatId). Após abrir a bubble, verificar checkpoint:
```typescript
// Se agente tem chatId mas conversa está vazia, verificar recover
const existingConvs = conversationsRef.current.get(agentId) ?? [];
if (existingConvs.length === 0) {
  fetch(`/api/memory/checkpoint?agentId=${agentId}`)
    .then((r) => r.json())
    .then((data) => {
      if (data.checkpoint) {
        // Sinalizar para próximo sendToAgent incluir recovering context
        // RecoverData definido no Step 2 acima
        pendingRecoverRef.current.set(agentId, {
          messages: data.checkpoint.messages ?? [],
          chatId: data.checkpoint.chatId,
        });
      }
    })
    .catch(() => {});
}
```

Em `sendToAgent`, antes de chamar `streamCommandToAgent`, incluir flag de recover no body se existir:
```typescript
const recoverData = pendingRecoverRef.current.get(agentId);
if (recoverData) pendingRecoverRef.current.delete(agentId);
// Passar recoverData para o body do fetch (a route vai usar no inject)
// Adicionar ao body do POST para /api/agents/command:
// ...(recoverData ? { recovering: true, recoverySnapshot: recoverData.messages } : {})
```

- [ ] **Step 6: Filtrar mensagens internas no save-conversations**

No autoSave e no handleBeforeUnload, ao construir o `payload` de conversas, filtrar mensagens internas:
```typescript
// Antes:
if (msgs.length > 0) payload[id] = msgs;

// Depois:
const visibleMsgs = msgs.filter((m) => !m.internal);
if (visibleMsgs.length > 0) payload[id] = visibleMsgs;
```

- [ ] **Step 7: Verificar build**

```bash
npm run build
```

Expected: build passa.

- [ ] **Step 8: Commit**

```bash
git add components/SpeechBubbleOverlay.tsx components/MainContent.tsx
git commit -m "feat: integrate wake/sleep/checkpoint/recover in MainContent and SpeechBubble"
```

---

### Task 13: /api/agents/command — buildContext + __internal: prefix + .gitignore

**Files:**
- Modify: `app/api/agents/command/route.ts`
- Modify: `lib/bmad/memory-bank.ts`
- Modify: `.gitignore`

**Leia `app/api/agents/command/route.ts` antes de modificar.**

- [ ] **Step 1: Substituir loadMemoryBank por buildContext na route**

Em `app/api/agents/command/route.ts`:

1. Adicionar imports no topo:
```typescript
import { buildContext, buildTextBlock } from "@/lib/memory/inject";
```

2. Localizar o código que chama `loadMemoryBank`. Deve ser algo como:
```typescript
const memoryContext = await loadMemoryBank(agentId);
```

Substituir por:
```typescript
const injectCtx = await buildContext(agentId, command);
const memoryContext = buildTextBlock(injectCtx);
```

3. Remover o import de `loadMemoryBank` se não for mais usado.

- [ ] **Step 2: Adicionar suporte a __internal: prefix**

Na route POST, localizar onde o `command` é extraído do body. Adicionar `internalCommand` ao destructure existente:

```typescript
const { agentId, command, action, modelId, internalCommand, recovering, recoverySnapshot } = body as { ... };
```

**IMPORTANTE: Inserir o bloco abaixo IMEDIATAMENTE ANTES da linha `const normalizedCmd = command.trim()...`**, antes de qualquer chamada a `handleWorkflowCommand`. Convenção: `__internal:{type}__` — strip de ambos delimitadores.

```typescript
// Comando interno — retorna JSON simples, não SSE
// Convenção: __internal:{type}__ — nunca entra no fluxo normal de spawn
if (internalCommand && typeof command === "string" && command.startsWith("__internal:")) {
  // Strip de ambos delimitadores: "__internal:" prefixo e "__" sufixo
  const internalType = command.replace(/^__internal:|__$/g, "");

  if (internalType === "handoff-summary") {
    // Usar Cursor CLI para gerar resumo de handoff como JSON simples
    const chatId = getChatId(agentId);
    if (!chatId) return NextResponse.json({ summary: null });

    return new Promise<Response>((resolve) => {
      const { node, index } = CURSOR_AGENT;
      const args = [
        index,
        "prompt",
        "--resume", chatId,
        "--output-format", "json",
        "--trust",
        "--workspace", WORKSPACE,
        "Summarize this session in 3 concise bullet points for memory handoff. Reply with only the bullet points.",
      ];

      let output = "";
      const proc = spawn(node, args, { env: getAgentEnv() });
      proc.stdout.on("data", (d: Buffer) => { output += d.toString(); });
      proc.on("close", () => {
        try {
          const parsed = JSON.parse(output);
          resolve(NextResponse.json({ summary: parsed.result ?? output.trim() }));
        } catch {
          resolve(NextResponse.json({ summary: output.trim() }));
        }
      });
      proc.on("error", () => resolve(NextResponse.json({ summary: null })));
    });
  }

  return NextResponse.json({ summary: null });
}
```

- [ ] **Step 3: Deprecar loadMemoryBank em memory-bank.ts**

Em `lib/bmad/memory-bank.ts`, adicionar comentário de deprecação no topo da função:
```typescript
/**
 * @deprecated Use lib/memory/inject.buildContext() instead.
 * Kept for backward compatibility — will be removed in a future version.
 */
export function loadMemoryBank(agentId: string): string | null {
```

(Não deletar a função ainda — pode ser usada em outros lugares.)

- [ ] **Step 4: Atualizar .gitignore**

Adicionar as três linhas ao `.gitignore` (idempotente — git ignora duplicatas):
```
# Memory Vault internals
.vault/
.memory/conversations/
.memory/**/*.bak
```

- [ ] **Step 5: Verificar build e lint**

```bash
npm run build && npm run lint
```

Expected: sem erros.

- [ ] **Step 6: Rodar todos os testes**

```bash
npm test
```

Expected: todos PASS.

- [ ] **Step 7: Commit final**

```bash
git add app/api/agents/command/route.ts lib/bmad/memory-bank.ts .gitignore
git commit -m "feat: integrate inject.buildContext into agents/command and add internal command support"
```

---

## Verificação Final

- [ ] **Rodar build de produção**

```bash
npm run build
```

Expected: build passa sem warnings de tipo.

- [ ] **Rodar todos os testes**

```bash
npm test
```

Expected: todos PASS (vault, search, session, inject, migrate).

- [ ] **Testar migração manualmente**

Com o servidor rodando (`npm run dev`):
```bash
curl -X POST http://localhost:3000/api/memory/migrate
```

Expected: `{ "migrated": [...], "skipped": [...] }` — os agentes existentes migrados para o vault estruturado.

- [ ] **Testar Memory Vault na UI**

1. Abrir `http://localhost:3000`
2. Clicar no botão 🧠 na TopBar
3. Verificar que o modal abre com os agentes e categorias
4. Verificar que a busca BM25 retorna resultados

- [ ] **Commit final de documentação**

```bash
git add docs/
git commit -m "docs: update CLAUDE.md with memory vault architecture"
```

---

## Resumo de Arquivos

| Arquivo | Status |
|---------|--------|
| `lib/memory/types.ts` | Novo |
| `lib/memory/vault.ts` | Novo |
| `lib/memory/search.ts` | Novo |
| `lib/memory/session.ts` | Novo |
| `lib/memory/inject.ts` | Novo |
| `lib/memory/migrate.ts` | Novo |
| `lib/memory/__tests__/vault.test.ts` | Novo |
| `lib/memory/__tests__/search.test.ts` | Novo |
| `lib/memory/__tests__/session.test.ts` | Novo |
| `lib/memory/__tests__/inject.test.ts` | Novo |
| `lib/memory/__tests__/migrate.test.ts` | Novo |
| `app/api/memory/vault/route.ts` | Novo |
| `app/api/memory/search/route.ts` | Novo |
| `app/api/memory/checkpoint/route.ts` | Novo |
| `app/api/memory/migrate/route.ts` | Novo |
| `components/MemoryVault.tsx` | Novo |
| `vitest.config.ts` | Novo |
| `components/TopBar.tsx` | Modificado |
| `components/Layout.tsx` | Modificado |
| `components/SpeechBubbleOverlay.tsx` | Modificado |
| `components/MainContent.tsx` | Modificado |
| `app/api/agents/command/route.ts` | Modificado |
| `app/globals.css` | Modificado |
| `lib/bmad/memory-bank.ts` | Modificado (deprecado) |
| `package.json` | Modificado |
| `.gitignore` | Modificado |
