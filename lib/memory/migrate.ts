// lib/memory/migrate.ts
import fs from "fs";
import path from "path";
import type { VaultCategory } from "./types";
import { appendEntry } from "./vault";

function memoryDir(): string {
  return process.env.MEMORY_DIR_OVERRIDE ?? path.resolve(process.cwd(), ".memory");
}

const SECTION_MAP: Record<string, VaultCategory> = {
  // PT
  "decisões": "decisions",
  "decisões técnicas": "decisions",
  "notas de sessão": "lessons",
  "contexto de projeto": "projects",
  "contexto": "projects",
  "aprendizados": "lessons",
  "preferências do utilizador": "lessons",
  "preferências do usuário": "lessons",
  "tarefas": "tasks",
  "handoffs": "handoffs",
  "projetos": "projects",
  // EN
  "decisions": "decisions",
  "lessons": "lessons",
  "tasks": "tasks",
  "projects": "projects",
  "findings": "lessons",
  "notes": "lessons",
  "context": "projects",
};

function classifySection(header: string): VaultCategory {
  const normalized = header.toLowerCase().trim();
  if (SECTION_MAP[normalized]) return SECTION_MAP[normalized];
  // Fuzzy match: check if any key is contained in the header
  for (const [key, cat] of Object.entries(SECTION_MAP)) {
    if (normalized.includes(key)) return cat;
  }
  return "lessons";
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
