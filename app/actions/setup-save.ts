"use server";

import fs from "fs";
import path from "path";
import type { BmadModule, Location } from "@/lib/types";
import { _resetConfigCache } from "@/lib/aiteam-config";

interface SaveSetupInput {
  bmadRoot: string;
  projectName: string;
  user: string;
  language: string;
  locations: Record<BmadModule, Location>;
}

export async function saveSetupConfig(
  data: SaveSetupInput
): Promise<{ ok: boolean; error?: string }> {
  try {
    const configPath = path.resolve(process.cwd(), "aiteam.config.json");

    // Lê config existente para preservar campos extras
    let existing: Record<string, unknown> = {};
    try {
      existing = JSON.parse(
        fs.readFileSync(configPath, "utf-8")
      ) as Record<string, unknown>;
    } catch {
      // sem config ainda — ok
    }

    const newConfig = {
      ...existing,
      bmadRoot: data.bmadRoot,
      projectName: data.projectName,
      user: data.user,
      language: data.language,
      locations: data.locations,
      setupComplete: true,
    };

    fs.writeFileSync(configPath, JSON.stringify(newConfig, null, 2), "utf-8");

    // Invalida cache de módulo para checkHealth() ler o novo setupComplete
    _resetConfigCache();

    // Cria .memory/_project.md se não existir
    const memoryDir = path.resolve(process.cwd(), ".memory");
    const projectMemoryPath = path.join(memoryDir, "_project.md");

    if (!fs.existsSync(memoryDir)) {
      fs.mkdirSync(memoryDir, { recursive: true });
    }

    if (!fs.existsSync(projectMemoryPath)) {
      fs.writeFileSync(
        projectMemoryPath,
        `# ${data.projectName}\n\nContexto compartilhado do projeto para todos os agentes.\n`,
        "utf-8"
      );
    }

    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}
