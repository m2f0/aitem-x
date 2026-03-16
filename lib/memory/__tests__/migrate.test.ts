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
