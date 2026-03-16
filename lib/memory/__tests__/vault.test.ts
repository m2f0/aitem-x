// lib/memory/__tests__/vault.test.ts
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import path from "path";
import os from "os";

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vault-test-"));
  process.env.MEMORY_DIR_OVERRIDE = tmpDir;
});

afterEach(async () => {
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
    await new Promise((r) => setTimeout(r, 2));
    await appendEntry("architect", "decisions", "Decisão B");
    const entries = await readCategory("architect", "decisions");
    expect(entries.length).toBe(2);
    expect(entries[0].content).toBe("Decisão B");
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
