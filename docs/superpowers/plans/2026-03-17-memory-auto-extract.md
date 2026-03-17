# Memory Auto-Extract (v2.1) Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar extracao automatica de memorias estruturadas das conversas via Cursor Agent CLI, acionada no encerramento de sessao e on-demand, com veto de 10 minutos na UI.

**Architecture:** `lib/memory/extract.ts` e o motor central — grava pending files e spawna o Cursor CLI para extrair JSON estruturado das conversas. Um novo endpoint `POST /api/memory/sleep` orquestra o encerramento de sessao (substituindo o fluxo quebrado de handoff-summary). `MemoryVault.tsx` exibe badge de veto para entradas `#llm-extracted` recentes.

**Tech Stack:** TypeScript, Next.js 15 App Router, Vitest, Node.js `child_process.spawn`, filesystem como banco de dados (pattern existente do projeto).

---

## File Map

| Acao | Arquivo | O que faz |
|------|---------|-----------|
| Criar | `lib/bmad/cursor-agent.ts` | `resolveCursorAgent()` e `getAgentEnv()` extraidos de command/route.ts |
| Criar | `lib/memory/extract.ts` | `enqueuePending()` + `processPending()` + helpers de parse |
| Criar | `lib/memory/__tests__/extract.test.ts` | Testes de enqueuePending e parse |
| Criar | `app/api/memory/sleep/route.ts` | Orquestra sleep() + enqueuePending() |
| Criar | `app/api/memory/extract/route.ts` | Trigger manual de processPending() |
| Criar | `scripts/extract-memories.mjs` | Batch script para historico |
| Modificar | `lib/memory/session.ts` | sleep() pula appendEntry se summary vazio |
| Modificar | `lib/memory/__tests__/session.test.ts` | Teste para sleep() com summary vazio |
| Modificar | `app/api/agents/command/route.ts` | Importa resolveCursorAgent de cursor-agent.ts |
| Modificar | `components/MemoryVault.tsx` | Badge llm + botao de veto (10 min) |
| Modificar | `components/MainContent.tsx` | handleCloseWithHandoff chama POST /api/memory/sleep |

---

## Task 1: Extrair `resolveCursorAgent` para utilitario compartilhado

**Files:**
- Criar: `lib/bmad/cursor-agent.ts`
- Modificar: `app/api/agents/command/route.ts`

- [ ] **Step 1.1: Criar `lib/bmad/cursor-agent.ts`**

```typescript
// lib/bmad/cursor-agent.ts
import path from "path";
import fs from "fs";

export interface CursorAgentPaths {
  node: string;
  index: string;
}

export function resolveCursorAgent(): CursorAgentPaths {
  const base = path.join(process.env.LOCALAPPDATA ?? "", "cursor-agent");
  const versionsDir = path.join(base, "versions");

  try {
    const dirs = fs
      .readdirSync(versionsDir)
      .filter((d) => /^\d{4}\.\d{1,2}\.\d{1,2}-[a-f0-9]+$/.test(d))
      .sort((a, b) => {
        const toNum = (s: string) => {
          const parts = s.split("-")[0].split(".");
          return parseInt(parts[0] + parts[1].padStart(2, "0") + parts[2].padStart(2, "0"));
        };
        return toNum(b) - toNum(a);
      });

    if (dirs.length > 0) {
      const latest = dirs[0];
      return {
        node: path.join(versionsDir, latest, "node.exe"),
        index: path.join(versionsDir, latest, "index.js"),
      };
    }
  } catch { /* fall through */ }

  return {
    node: path.join(base, "node.exe"),
    index: path.join(base, "index.js"),
  };
}

export function getAgentEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    NODE_COMPILE_CACHE: path.join(process.env.LOCALAPPDATA ?? "", "cursor-compile-cache"),
    CURSOR_INVOKED_AS: "agent.cmd",
  };
}
```

- [ ] **Step 1.2: Atualizar `app/api/agents/command/route.ts`**

Remover as definicoes locais de `resolveCursorAgent` e `getAgentEnv` (linhas 21-60) e substituir pelo import:

```typescript
import { resolveCursorAgent, getAgentEnv } from "@/lib/bmad/cursor-agent";
```

Remover tambem a linha `function getAgentEnv() { ... }` completa. A linha `const CURSOR_AGENT = resolveCursorAgent();` permanece igual.

- [ ] **Step 1.3: Verificar build**

```bash
npm run build
```

Esperado: build sem erros. Se houver erro de TypeScript, verificar se `getAgentEnv` retorna o tipo correto (`NodeJS.ProcessEnv`).

- [ ] **Step 1.4: Commit**

```bash
git add lib/bmad/cursor-agent.ts app/api/agents/command/route.ts
git commit -m "refactor: extract resolveCursorAgent to lib/bmad/cursor-agent.ts"
```

---

## Task 2: Patch `session.ts` — pular handoff vazio

**Files:**
- Modificar: `lib/memory/session.ts`
- Modificar: `lib/memory/__tests__/session.test.ts`

- [ ] **Step 2.1: Escrever o teste que vai falhar**

Adicionar dentro do bloco `describe("session", ...)` existente em `lib/memory/__tests__/session.test.ts` (antes do fechamento do `}`):

**Importante:** o teste DEVE ficar dentro do `describe("session")` para herdar os `beforeEach`/`afterEach` que configuram `MEMORY_DIR_OVERRIDE` e chamam `vi.resetModules()`.

```typescript
it("sleep com summary vazio nao cria entrada em handoffs", async () => {
  const { sleep } = await import("../session");
  await sleep("dev", msgs, "");
  const { readCategory } = await import("../vault");
  const entries = await readCategory("dev", "handoffs");
  expect(entries.length).toBe(0);
});
```

- [ ] **Step 2.2: Rodar o teste para confirmar que falha**

```bash
npx vitest run lib/memory/__tests__/session.test.ts
```

Esperado: FAIL no novo teste — `expect(entries.length).toBe(0)` falhara pois entries.length sera 1 (entrada vazia criada).

- [ ] **Step 2.3: Implementar a correcao em `session.ts`**

Alterar a funcao `sleep`:

```typescript
export async function sleep(
  agentId: string,
  messages: ConversationMessage[],
  summary: string
): Promise<void> {
  // Pula appendEntry se summary vazio — handoff sera gerado pelo LLM (extract.ts)
  if (summary) await appendEntry(agentId, "handoffs", summary);
  await checkpoint(agentId, messages);
}
```

- [ ] **Step 2.4: Rodar todos os testes de session**

```bash
npx vitest run lib/memory/__tests__/session.test.ts
```

Esperado: todos os 6 testes PASS (5 existentes + 1 novo).

- [ ] **Step 2.5: Commit**

```bash
git add lib/memory/session.ts lib/memory/__tests__/session.test.ts
git commit -m "fix: sleep() skips handoff appendEntry when summary is empty"
```

---

## Task 3: Criar `lib/memory/extract.ts` — motor de extracao

**Files:**
- Criar: `lib/memory/extract.ts`
- Criar: `lib/memory/__tests__/extract.test.ts`

- [ ] **Step 3.1: Escrever os testes de `enqueuePending` e parse**

Criar `lib/memory/__tests__/extract.test.ts`:

```typescript
// lib/memory/__tests__/extract.test.ts
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import path from "path";
import os from "os";
import type { ConversationMessage } from "../types";

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "extract-test-"));
  process.env.MEMORY_DIR_OVERRIDE = tmpDir;
});

afterEach(async () => {
  vi.resetModules(); // Limpa cache de modulos para que MEMORY_DIR_OVERRIDE seja relido
  delete process.env.MEMORY_DIR_OVERRIDE;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const msgs: ConversationMessage[] = [
  { role: "user", text: "vamos usar SSE ao invés de WebSocket" },
  { role: "agent", text: "Decidimos usar SSE. O problema era a latência do WebSocket." },
];

describe("enqueuePending", () => {
  it("grava pending file com agentId, chatId e messages", async () => {
    const { enqueuePending } = await import("../extract");
    await enqueuePending("bmad-master", msgs, "chat-123");

    const pendingPath = path.join(tmpDir, ".vault", "pending", "bmad-master.json");
    expect(fs.existsSync(pendingPath)).toBe(true);

    const data = JSON.parse(fs.readFileSync(pendingPath, "utf-8"));
    expect(data.agentId).toBe("bmad-master");
    expect(data.chatId).toBe("chat-123");
    expect(data.messages).toHaveLength(2);
    expect(data.queuedAt).toBeTypeOf("number");
  });

  it("grava pending file sem chatId quando nao fornecido", async () => {
    const { enqueuePending } = await import("../extract");
    await enqueuePending("dev", msgs);

    const pendingPath = path.join(tmpDir, ".vault", "pending", "dev.json");
    const data = JSON.parse(fs.readFileSync(pendingPath, "utf-8"));
    expect(data.chatId).toBeUndefined();
  });

  it("sobrescreve pending file anterior do mesmo agente", async () => {
    const { enqueuePending } = await import("../extract");
    await enqueuePending("bmad-master", msgs, "chat-1");
    await enqueuePending("bmad-master", msgs, "chat-2");

    const pendingPath = path.join(tmpDir, ".vault", "pending", "bmad-master.json");
    const data = JSON.parse(fs.readFileSync(pendingPath, "utf-8"));
    expect(data.chatId).toBe("chat-2");
  });
});

describe("parseExtractedJson", () => {
  it("extrai JSON valido de output limpo", async () => {
    const { parseExtractedJson } = await import("../extract");
    const output = JSON.stringify({
      decisions: ["Usar SSE #llm-extracted"],
      lessons: [],
      handoffs: ["Sessao focou em streaming #llm-extracted"],
      tasks: [],
      projects: [],
    });
    const result = parseExtractedJson(output);
    expect(result).not.toBeNull();
    expect(result!.decisions).toHaveLength(1);
    expect(result!.handoffs).toHaveLength(1);
  });

  it("extrai JSON mesmo com texto extra ao redor", async () => {
    const { parseExtractedJson } = await import("../extract");
    const output = `Aqui esta o resultado:\n${JSON.stringify({ decisions: ["d1"], lessons: [], handoffs: ["h1"], tasks: [], projects: [] })}\nFim.`;
    const result = parseExtractedJson(output);
    expect(result).not.toBeNull();
    expect(result!.decisions[0]).toBe("d1");
  });

  it("retorna null para output invalido", async () => {
    const { parseExtractedJson } = await import("../extract");
    expect(parseExtractedJson("nao e json")).toBeNull();
    expect(parseExtractedJson("")).toBeNull();
  });

  it("limita a 3 itens por categoria e 1 handoff", async () => {
    const { parseExtractedJson } = await import("../extract");
    const output = JSON.stringify({
      decisions: ["d1", "d2", "d3", "d4", "d5"],
      lessons: ["l1", "l2", "l3", "l4"],
      handoffs: ["h1", "h2"],
      tasks: [],
      projects: [],
    });
    const result = parseExtractedJson(output);
    expect(result!.decisions).toHaveLength(3);
    expect(result!.lessons).toHaveLength(3);
    expect(result!.handoffs).toHaveLength(1);
  });
});
```

- [ ] **Step 3.2: Rodar testes para confirmar que falham**

```bash
npx vitest run lib/memory/__tests__/extract.test.ts
```

Esperado: FAIL — modulo `extract` nao existe ainda.

- [ ] **Step 3.3: Implementar `lib/memory/extract.ts`**

```typescript
// lib/memory/extract.ts
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import type { ConversationMessage, VaultCategory } from "./types";
import { appendEntry, listAgents } from "./vault";
import { resolveCursorAgent, getAgentEnv } from "@/lib/bmad/cursor-agent";

const EXTRACT_TIMEOUT_MS = 30_000;
const MAX_ITEMS = 3;

interface PendingFile {
  agentId: string;
  chatId?: string;
  queuedAt: number;
  messages: ConversationMessage[];
}

interface ExtractedMemories {
  decisions: string[];
  lessons: string[];
  handoffs: string[];
  tasks: string[];
  projects: string[];
}

export interface ExtractResult {
  decisions: number;
  lessons: number;
  handoffs: number;
  tasks: number;
  projects: number;
}

function memoryDir(): string {
  return process.env.MEMORY_DIR_OVERRIDE ?? path.resolve(process.cwd(), ".memory");
}

function pendingPath(agentId: string): string {
  return path.join(memoryDir(), ".vault", "pending", `${agentId}.json`);
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export async function enqueuePending(
  agentId: string,
  messages: ConversationMessage[],
  chatId?: string
): Promise<void> {
  const filePath = pendingPath(agentId);
  ensureDir(path.dirname(filePath));
  const pending: PendingFile = { agentId, queuedAt: Date.now(), messages };
  if (chatId) pending.chatId = chatId;
  fs.writeFileSync(filePath, JSON.stringify(pending, null, 2), "utf-8");
}

export function parseExtractedJson(output: string): ExtractedMemories | null {
  if (!output) return null;
  const match = output.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const raw = JSON.parse(match[0]) as Partial<ExtractedMemories>;
    return {
      decisions: (raw.decisions ?? []).slice(0, MAX_ITEMS),
      lessons:   (raw.lessons   ?? []).slice(0, MAX_ITEMS),
      handoffs:  (raw.handoffs  ?? []).slice(0, 1),
      tasks:     (raw.tasks     ?? []).slice(0, MAX_ITEMS),
      projects:  (raw.projects  ?? []).slice(0, MAX_ITEMS),
    };
  } catch {
    return null;
  }
}

function buildTranscript(messages: ConversationMessage[]): string {
  return messages
    .map((m) => `[${m.role}]: ${m.text}`)
    .join("\n");
}

function buildExtractionPrompt(transcript: string): string {
  return `Analyze this conversation and extract structured memories.
Output ONLY valid JSON in this exact format — no markdown, no explanation:

{
  "decisions": ["..."],
  "lessons": ["..."],
  "handoffs": ["One paragraph summary of what was done and what comes next"],
  "tasks": ["- [ ] task description"],
  "projects": ["..."]
}

Rules:
- decisions: technical or architectural choices made ("we decided", "vamos usar", "escolhemos")
- lessons: bugs fixed, insights, things learned ("the problem was", "aprendi", "fix:")
- handoffs: ONE summary paragraph of the session (always generate this)
- tasks: open action items in checkbox format
- projects: new project context or goals identified
- Empty array [] if nothing found for a category
- Max 3 items per category except handoffs (always 1)

Conversation:
${transcript}`;
}

async function spawnExtraction(prompt: string): Promise<string> {
  const cursorAgent = resolveCursorAgent();
  return new Promise((resolve, reject) => {
    let timedOut = false;

    const proc = spawn(
      cursorAgent.node,
      [cursorAgent.index, "prompt", "--output-format", "stream-json", "--stream-partial-output", "--trust", prompt],
      {
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
        env: getAgentEnv(),
      }
    );

    // Timeout manual — mais confiavel que a opcao `timeout` do spawn no Windows
    const timer = setTimeout(() => {
      timedOut = true;
      proc.kill();
    }, EXTRACT_TIMEOUT_MS);

    let output = "";
    proc.stdout?.on("data", (chunk: Buffer) => { output += chunk.toString(); });

    proc.on("close", () => {
      clearTimeout(timer);
      if (timedOut) {
        reject(new Error("CLI timeout"));
      } else {
        resolve(output);
      }
    });
    proc.on("error", (e) => { clearTimeout(timer); reject(e); });
  });
}

async function saveExtracted(agentId: string, extracted: ExtractedMemories): Promise<ExtractResult> {
  const counts: ExtractResult = { decisions: 0, lessons: 0, handoffs: 0, tasks: 0, projects: 0 };

  const categories: Array<{ key: keyof ExtractedMemories; cat: VaultCategory }> = [
    { key: "decisions", cat: "decisions" },
    { key: "lessons",   cat: "lessons"   },
    { key: "handoffs",  cat: "handoffs"  },
    { key: "tasks",     cat: "tasks"     },
    { key: "projects",  cat: "projects"  },
  ];

  for (const { key, cat } of categories) {
    for (const item of extracted[key]) {
      // Embutir #llm-extracted no conteudo para sobreviver a updateEntry()
      const content = item.includes("#llm-extracted") ? item : `${item} #llm-extracted`;
      await appendEntry(agentId, cat, content);
      counts[key]++;
    }
  }

  return counts;
}

export async function processPending(agentId: string): Promise<{ extracted: ExtractResult | null; skipped: boolean; error?: string }> {
  const filePath = pendingPath(agentId);

  if (!fs.existsSync(filePath)) {
    return { extracted: null, skipped: true };
  }

  let pending: PendingFile;
  try {
    pending = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    fs.rmSync(filePath, { force: true });
    return { extracted: null, skipped: false, error: "Invalid pending file" };
  }

  const transcript = buildTranscript(pending.messages);
  const prompt = buildExtractionPrompt(transcript);

  let output: string;
  try {
    output = await spawnExtraction(prompt);
  } catch (e) {
    // CLI timeout ou indisponivel: pending permanece para retry manual
    return { extracted: null, skipped: false, error: String(e) };
  }

  const extracted = parseExtractedJson(output);
  if (!extracted) {
    // Output invalido: remove pending para nao tentar de novo
    fs.rmSync(filePath, { force: true });
    return { extracted: null, skipped: false, error: "Invalid JSON from CLI" };
  }

  const counts = await saveExtracted(agentId, extracted);
  fs.rmSync(filePath, { force: true });
  return { extracted: counts, skipped: false };
}

export async function listPendingAgents(): Promise<string[]> {
  const pendingDir = path.join(memoryDir(), ".vault", "pending");
  if (!fs.existsSync(pendingDir)) return [];
  return fs
    .readdirSync(pendingDir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.replace(".json", ""));
}
```

- [ ] **Step 3.4: Rodar testes de extract**

```bash
npx vitest run lib/memory/__tests__/extract.test.ts
```

Esperado: todos os 7 testes PASS.

- [ ] **Step 3.5: Rodar todos os testes do projeto**

```bash
npx vitest run
```

Esperado: todos os testes PASS.

- [ ] **Step 3.6: Commit**

```bash
git add lib/memory/extract.ts lib/memory/__tests__/extract.test.ts
git commit -m "feat: add lib/memory/extract — enqueuePending, parseExtractedJson, processPending"
```

---

## Task 4: Criar `app/api/memory/sleep/route.ts`

**Files:**
- Criar: `app/api/memory/sleep/route.ts`

- [ ] **Step 4.1: Criar o endpoint**

```typescript
// app/api/memory/sleep/route.ts
import { NextRequest, NextResponse } from "next/server";
import { sleep } from "@/lib/memory/session";
import { enqueuePending } from "@/lib/memory/extract";
import { getChatId } from "@/lib/bmad/chat-sessions";

function validateAgentId(agentId: unknown): agentId is string {
  return typeof agentId === "string" && /^[\w\-]+$/.test(agentId);
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { agentId, messages, summary } = body;

  if (!validateAgentId(agentId)) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }

  if (!Array.isArray(messages)) {
    return NextResponse.json({ error: "messages deve ser um array" }, { status: 400 });
  }

  try {
    const chatId = getChatId(agentId) ?? undefined;
    await sleep(agentId, messages, summary ?? "");
    await enqueuePending(agentId, messages, chatId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
```

- [ ] **Step 4.2: Verificar build**

```bash
npm run build
```

Esperado: build sem erros. O endpoint aparecera na lista de rotas dinamicas.

- [ ] **Step 4.3: Testar manualmente via curl**

Com servidor rodando (`npm run dev`):

```bash
curl -X POST http://localhost:3000/api/memory/sleep \
  -H "Content-Type: application/json" \
  -d '{"agentId":"bmad-master","messages":[{"role":"user","text":"oi"},{"role":"agent","text":"ola"}]}'
```

Esperado: `{"ok":true}` e arquivo `.memory/.vault/pending/bmad-master.json` criado.

- [ ] **Step 4.4: Commit**

```bash
git add app/api/memory/sleep/route.ts
git commit -m "feat: add POST /api/memory/sleep endpoint"
```

---

## Task 5: Criar `app/api/memory/extract/route.ts`

**Files:**
- Criar: `app/api/memory/extract/route.ts`

- [ ] **Step 5.1: Criar o endpoint**

```typescript
// app/api/memory/extract/route.ts
import { NextRequest, NextResponse } from "next/server";
import { processPending, listPendingAgents } from "@/lib/memory/extract";

function validateAgentId(agentId: unknown): agentId is string {
  return typeof agentId === "string" && /^[\w\-]+$/.test(agentId);
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { agentId, all } = body;

  // Modo "todos os agentes"
  if (all === true) {
    const agents = await listPendingAgents();
    const results = await Promise.allSettled(
      agents.map(async (id) => {
        const result = await processPending(id);
        return { agentId: id, ...result };
      })
    );
    return NextResponse.json({
      results: results.map((r) =>
        r.status === "fulfilled"
          ? r.value
          : { agentId: "unknown", extracted: null, skipped: false, error: String(r.reason) }
      ),
    });
  }

  // Modo agente especifico
  if (!validateAgentId(agentId)) {
    return NextResponse.json({ error: "Invalid parameter" }, { status: 400 });
  }

  try {
    const result = await processPending(agentId);
    return NextResponse.json({ agentId, ...result });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
```

- [ ] **Step 5.2: Verificar build**

```bash
npm run build
```

Esperado: build sem erros.

- [ ] **Step 5.3: Testar manualmente — sem pending file (skipped)**

```bash
curl -X POST http://localhost:3000/api/memory/extract \
  -H "Content-Type: application/json" \
  -d '{"agentId":"dev"}'
```

Esperado: `{"agentId":"dev","extracted":null,"skipped":true}`

- [ ] **Step 5.4: Commit**

```bash
git add app/api/memory/extract/route.ts
git commit -m "feat: add POST /api/memory/extract endpoint"
```

---

## Task 6: Atualizar `MainContent.tsx` — simplificar `handleCloseWithHandoff`

**Files:**
- Modificar: `components/MainContent.tsx`

- [ ] **Step 6.1: Localizar a funcao `handleCloseWithHandoff`**

Abrir `components/MainContent.tsx`. A funcao esta em torno da linha 334 e faz:
1. `fetch("/api/memory/checkpoint", ...)` — salva checkpoint
2. `streamCommandToAgent(agentId, "__internal:handoff-summary__", ...)` — fluxo quebrado (nunca gera summary)

- [ ] **Step 6.2: Substituir as duas chamadas por `POST /api/memory/sleep`**

Substituir o corpo da funcao:

```typescript
const handleCloseWithHandoff = useCallback((agentId: string) => {
  const messages = conversationsRef.current.get(agentId) ?? [];
  const nonInternal = messages.filter((m) => !m.internal);
  if (nonInternal.length > 0) {
    fetch("/api/memory/sleep", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentId, messages: nonInternal }),
    }).catch(() => {});
  }
  dismissResponse(agentId);
}, [dismissResponse]);
```

**Remover completamente** a chamada a `streamCommandToAgent` que usava `"__internal:handoff-summary__"`.

- [ ] **Step 6.3: Verificar se `streamCommandToAgent` ainda e usado em outros lugares**

```bash
grep -n "__internal:handoff-summary__" components/MainContent.tsx
```

Esperado: zero resultados (a chamada foi removida).

- [ ] **Step 6.4: Build + lint**

```bash
npm run lint && npm run build
```

Esperado: sem erros.

- [ ] **Step 6.5: Commit**

```bash
git add components/MainContent.tsx
git commit -m "refactor: simplify handleCloseWithHandoff — use POST /api/memory/sleep, retire broken handoff-summary flow"
```

---

## Task 7: Atualizar `MemoryVault.tsx` — badge de veto

**Files:**
- Modificar: `components/MemoryVault.tsx`

- [ ] **Step 7.1: Adicionar funcao helper e botao de veto na lista de entradas**

Localizar onde as entradas sao renderizadas em `components/MemoryVault.tsx` (por volta da linha 180+, dentro do `.memory-vault-content`).

Adicionar a funcao helper (antes do `return` do componente):

```typescript
const VETO_WINDOW_MS = 10 * 60 * 1000; // 10 minutos

function isLlmExtracted(entry: VaultEntry): boolean {
  return (
    entry.tags.includes("llm-extracted") &&
    Date.now() - Number(entry.id) < VETO_WINDOW_MS
  );
}
```

- [ ] **Step 7.2: Adicionar badge e botao de veto na renderizacao de cada entrada**

O componente usa a estrutura real (verificar linhas 213-246 do componente):

```
<div className="memory-vault-entry">           ← container da entrada
  <div className="memory-vault-entry-meta">    ← linha de metadados (data + tags)
    <span className="memory-vault-entry-date"> ← data
    <span className="memory-vault-tag">        ← tags
  <div className="memory-vault-entry-content"> ← conteudo (na branch de visualizacao)
  <div className="memory-vault-entry-actions"> ← botoes edit/deletar
```

**Nao reescrever o componente.** Fazer dois inserts cirurgicos:

1. **Badge `🤖 llm`**: inserir antes do `<span className="memory-vault-entry-date">` dentro de `memory-vault-entry-meta`:

```tsx
{isLlmExtracted(entry) && (
  <span className="memory-vault-llm-badge" title="Extraido por LLM — clique X para descartar">
    🤖 llm
  </span>
)}
```

2. **Botao de veto**: inserir como PRIMEIRO filho dentro do `<div className="memory-vault-entry-actions">` existente (antes dos botoes de editar/deletar):

```tsx
{isLlmExtracted(entry) && (
  <button
    className="memory-vault-veto-btn"
    title="Descartar entrada LLM"
    onClick={() => handleDelete(entry.id)}
  >
    ✕
  </button>
)}
```

- [ ] **Step 7.3: Adicionar CSS para `.memory-vault-llm-badge` e `.memory-vault-veto-btn`**

Em `app/globals.css`, dentro da secao de Memory Vault (buscar por `.memory-vault`), adicionar:

```css
.memory-vault-llm-badge {
  font-size: 0.7rem;
  color: var(--pixel-accent, #e94560);
  border: 1px solid var(--pixel-accent, #e94560);
  padding: 0 4px;
  margin-right: 6px;
  letter-spacing: 1px;
}

.memory-vault-veto-btn {
  background: transparent;
  border: 1px solid var(--pixel-accent, #e94560);
  color: var(--pixel-accent, #e94560);
  cursor: pointer;
  padding: 0 6px;
  font-family: inherit;
  font-size: 0.8rem;
}

.memory-vault-veto-btn:hover {
  background: var(--pixel-accent, #e94560);
  color: #fff;
}
```

- [ ] **Step 7.4: Build + teste visual**

```bash
npm run build
```

Esperado: build sem erros.

Abrir `http://localhost:3000`, clicar no 🧠 para abrir o MemoryVault, criar uma entrada com `#llm-extracted` no conteudo e verificar se o badge aparece (dentro dos primeiros 10 minutos da criacao).

- [ ] **Step 7.5: Commit**

```bash
git add components/MemoryVault.tsx app/globals.css
git commit -m "feat: add llm-extracted veto badge to MemoryVault (10-min window)"
```

---

## Task 8: Criar `scripts/extract-memories.mjs`

**Files:**
- Criar: `scripts/extract-memories.mjs`

- [ ] **Step 8.1: Criar o script**

```javascript
/**
 * extract-memories.mjs
 * Extrai memorias estruturadas de conversas historicas via LLM (POST /api/memory/extract).
 *
 * Pre-requisito: servidor Next.js rodando em http://localhost:3000
 *
 * Uso:
 *   node scripts/extract-memories.mjs --agent bmad-master   # agente especifico
 *   node scripts/extract-memories.mjs --all                 # todos os agentes
 *   node scripts/extract-memories.mjs --all --dry-run       # preview sem salvar
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CONV_DIR = path.join(ROOT, ".memory", "conversations");
const VAULT_DIR = path.join(ROOT, ".memory", ".vault");
const EXTRACTED_SESSIONS_PATH = path.join(VAULT_DIR, "extracted-sessions.json");
const PENDING_DIR = path.join(VAULT_DIR, "pending");
const BASE_URL = "http://localhost:3000";
const SESSION_GAP_MS = 15 * 60 * 1000;

const args = process.argv.slice(2);
const agentArg = args.find((_, i) => args[i - 1] === "--agent");
const allMode = args.includes("--all");
const dryRun = args.includes("--dry-run");

function loadExtractedSessions() {
  if (!fs.existsSync(EXTRACTED_SESSIONS_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(EXTRACTED_SESSIONS_PATH, "utf-8"));
  } catch {
    return {};
  }
}

function saveExtractedSessions(data) {
  fs.mkdirSync(VAULT_DIR, { recursive: true });
  fs.writeFileSync(EXTRACTED_SESSIONS_PATH, JSON.stringify(data, null, 2));
}

function parseTimestampFromFilename(filename) {
  const match = filename.match(/(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d+Z)\.json$/);
  if (!match) return null;
  const iso = match[1].replace(/T(\d{2})-(\d{2})-(\d{2})-(\d+)Z/, "T$1:$2:$3.$4Z");
  return new Date(iso);
}

function groupIntoSessions(files) {
  const parsed = files
    .map((f) => {
      const ts = parseTimestampFromFilename(f);
      return { file: f, ts };
    })
    .filter((x) => x.ts)
    .sort((a, b) => a.ts - b.ts);

  const sessions = [];
  let current = [];
  for (const item of parsed) {
    if (current.length === 0) {
      current.push(item);
    } else {
      const last = current[current.length - 1];
      if (item.ts - last.ts <= SESSION_GAP_MS) {
        current.push(item);
      } else {
        sessions.push(current);
        current = [item];
      }
    }
  }
  if (current.length > 0) sessions.push(current);
  return sessions;
}

async function checkServer() {
  try {
    const res = await fetch(`${BASE_URL}/api/memory/vault`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    console.log("Servidor: OK");
  } catch (e) {
    console.error(`ERRO: Servidor nao disponivel em ${BASE_URL}: ${e.message}`);
    process.exit(1);
  }
}

async function extractAgent(agentId, extractedSessions) {
  const allFiles = fs.existsSync(CONV_DIR)
    ? fs.readdirSync(CONV_DIR).filter((f) => f.startsWith(agentId + "_") && f.endsWith(".json"))
    : [];

  const sessions = groupIntoSessions(allFiles);
  const known = extractedSessions[agentId] ?? [];

  let processed = 0;
  let skipped = 0;
  let errors = 0;

  for (const session of sessions) {
    // Chave da sessao = timestamp ISO do arquivo mais antigo do grupo (ms).
    // O script batch NAO chama enqueuePending() — escreve o pending file diretamente
    // com queuedAt = sessionKey, e armazena o mesmo valor no dedup registry.
    // Isso e internamente consistente: o registro reflete o queuedAt gravado no pending file.
    const sessionKey = session[0].ts.getTime();
    if (known.includes(sessionKey)) {
      skipped++;
      continue;
    }

    // Pegar o arquivo com mais mensagens (melhor snapshot)
    let bestFile = session[0].file;
    let bestCount = 0;
    for (const { file } of session) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(CONV_DIR, file), "utf-8"));
        if ((data.messages ?? []).length > bestCount) {
          bestCount = data.messages.length;
          bestFile = file;
        }
      } catch { /* ignore */ }
    }

    let messages = [];
    try {
      const data = JSON.parse(fs.readFileSync(path.join(CONV_DIR, bestFile), "utf-8"));
      messages = (data.messages ?? []).filter((m) => m.text && m.text.trim());
    } catch {
      errors++;
      continue;
    }

    if (messages.length < 4) {
      skipped++;
      // Registrar como processado para nao tentar de novo
      extractedSessions[agentId] = [...(extractedSessions[agentId] ?? []), sessionKey];
      continue;
    }

    if (dryRun) {
      console.log(`  [DRY-RUN] Sessao ${new Date(sessionKey).toISOString()} — ${messages.length} msgs`);
      processed++;
      continue;
    }

    // Gravar pending file
    fs.mkdirSync(PENDING_DIR, { recursive: true });
    fs.writeFileSync(
      path.join(PENDING_DIR, `${agentId}.json`),
      JSON.stringify({ agentId, queuedAt: sessionKey, messages }),
      "utf-8"
    );

    // Chamar extract
    try {
      const res = await fetch(`${BASE_URL}/api/memory/extract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId }),
      });
      const data = await res.json();

      if (data.error) {
        console.error(`  ERRO na sessao ${new Date(sessionKey).toISOString()}: ${data.error}`);
        errors++;
        continue;
      }

      // Registrar como extraido (mesmo se skipped — nao tentar de novo)
      extractedSessions[agentId] = [...(extractedSessions[agentId] ?? []), sessionKey];
      saveExtractedSessions(extractedSessions);
      processed++;

      const counts = data.extracted ?? {};
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      console.log(`  Sessao ${new Date(sessionKey).toISOString()} — ${total} entradas extraidas`);
    } catch (e) {
      console.error(`  ERRO fetch: ${e.message}`);
      errors++;
    }

    // Pequena pausa para nao sobrecarregar o CLI
    await new Promise((r) => setTimeout(r, 200));
  }

  return { sessions: sessions.length, processed, skipped, errors };
}

async function main() {
  console.log("Memory Extract Script");
  console.log("=====================");
  if (dryRun) console.log("MODO DRY-RUN — nenhuma entrada sera salva\n");

  await checkServer();

  const extractedSessions = loadExtractedSessions();

  const agents = agentArg
    ? [agentArg]
    : allMode
    ? (fs.existsSync(CONV_DIR)
        ? [...new Set(fs.readdirSync(CONV_DIR).map((f) => f.split("_")[0]))]
        : [])
    : [];

  if (agents.length === 0) {
    console.error("Use --agent <id> ou --all");
    process.exit(1);
  }

  const totals = {};
  for (const agent of agents) {
    console.log(`\nProcessando: ${agent}`);
    totals[agent] = await extractAgent(agent, extractedSessions);
  }

  console.log("\n=== RESUMO ===");
  for (const [agent, stats] of Object.entries(totals)) {
    console.log(`${agent}: ${stats.processed} processadas, ${stats.skipped} ignoradas, ${stats.errors} erros (de ${stats.sessions} sessoes)`);
  }
}

main().catch((e) => {
  console.error("Erro fatal:", e);
  process.exit(1);
});
```

- [ ] **Step 8.2: Testar dry-run**

Com servidor rodando:

```bash
node scripts/extract-memories.mjs --agent bmad-master --dry-run
```

Esperado: lista de sessoes encontradas sem nenhum arquivo criado. Se `CONV_DIR` nao existir, script imprime "0 sessions" sem erro.

- [ ] **Step 8.3: Commit**

```bash
git add scripts/extract-memories.mjs
git commit -m "feat: add extract-memories.mjs batch script for historical conversations"
```

---

## Task 9: Verificacao final e merge

- [ ] **Step 9.1: Rodar todos os testes**

```bash
npx vitest run
```

Esperado: todos os testes PASS, nenhum novo teste falhando.

- [ ] **Step 9.2: Build de producao**

```bash
npm run lint && npm run build
```

Esperado: sem erros ou warnings novos.

- [ ] **Step 9.3: Smoke test end-to-end manual**

1. Iniciar servidor: `npm run dev`
2. Abrir `http://localhost:3000` no browser
3. Enviar 1-2 mensagens para o `bmad-master`
4. Fechar a janela de chat do agente (disparar `handleCloseWithHandoff`)
5. Verificar que `.memory/.vault/pending/bmad-master.json` foi criado:
   ```bash
   cat .memory/.vault/pending/bmad-master.json
   ```
6. Disparar a extracao manualmente:
   ```bash
   curl -X POST http://localhost:3000/api/memory/extract \
     -H "Content-Type: application/json" \
     -d '{"agentId":"bmad-master"}'
   ```
7. Verificar que o pending file foi removido e entradas `#llm-extracted` foram criadas:
   ```bash
   curl "http://localhost:3000/api/memory/vault?agentId=bmad-master&counts=true"
   ```
8. Abrir MemoryVault UI (botao 🧠) e verificar badge `🤖 llm` nas entradas recentes.

- [ ] **Step 9.4: Push e merge para main**

```bash
git push origin develop
git checkout main && git merge develop --no-edit && git push origin main
git checkout develop
```
