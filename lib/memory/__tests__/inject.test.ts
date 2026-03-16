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
