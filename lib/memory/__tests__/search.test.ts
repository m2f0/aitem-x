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
