"use server";

import fs from "fs";
import path from "path";
import type { BmadModule, Location } from "@/lib/types";
import { _resetConfigCache } from "@/lib/aiteam-config";
import { discoverBmad } from "@/lib/bmad/discovery";

function updateBmadConfigs(bmadRoot: string, user: string, language: string, projectName: string) {
  const bmadDir = path.resolve(process.cwd(), bmadRoot, "bmad");
  if (!fs.existsSync(bmadDir)) return;

  try {
    const entries = fs.readdirSync(bmadDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith("_")) continue;
      const configPath = path.join(bmadDir, entry.name, "config.yaml");
      if (!fs.existsSync(configPath)) continue;

      let content = fs.readFileSync(configPath, "utf-8");
      if (user) content = content.replace(/^(user_name:\s*).+$/m, `$1${user}`);
      if (language) content = content.replace(/^(communication_language:\s*).+$/m, `$1${language}`);
      if (projectName && content.match(/^project_name:/m)) {
        content = content.replace(/^(project_name:\s*).+$/m, `$1${projectName}`);
      }
      fs.writeFileSync(configPath, content, "utf-8");
    }
  } catch { /* non-critical — agents will fallback to aiteam.config.json */ }
}

interface SaveSetupInput {
  bmadRoot: string;
  projectName: string;
  user: string;
  language: string;
  locations: Record<BmadModule, Location>;
}

export async function saveSetupConfig(
  data: SaveSetupInput
): Promise<{ ok: boolean; error?: string; agentsCreated?: number }> {
  try {
    const configPath = path.resolve(process.cwd(), "aiteam.config.json");

    let existing: Record<string, unknown> = {};
    try {
      existing = JSON.parse(
        fs.readFileSync(configPath, "utf-8")
      ) as Record<string, unknown>;
    } catch { /* no config yet */ }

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
    _resetConfigCache();

    // ── Update BMAD config.yaml files with user settings ─────
    updateBmadConfigs(data.bmadRoot, data.user, data.language, data.projectName);

    // ── Create .memory directory + project context ──────────────
    const memoryDir = path.resolve(process.cwd(), ".memory");
    if (!fs.existsSync(memoryDir)) {
      fs.mkdirSync(memoryDir, { recursive: true });
    }

    const projectMemoryPath = path.join(memoryDir, "_project.md");
    if (!fs.existsSync(projectMemoryPath)) {
      fs.writeFileSync(
        projectMemoryPath,
        `# ${data.projectName}\n\nContexto compartilhado do projeto para todos os agentes.\n`,
        "utf-8"
      );
    }

    // ── Create per-agent memory files ──────────────────────────
    let agentsCreated = 0;
    try {
      const discovery = discoverBmad(data.bmadRoot);
      if (discovery.bmadFound) {
        for (const agent of discovery.agents) {
          const agentMemPath = path.join(memoryDir, `${agent.id}.md`);
          if (!fs.existsSync(agentMemPath)) {
            fs.writeFileSync(
              agentMemPath,
              `# ${agent.id}\n\nBanco de memória para o agente ${agent.id}.\n\n## Decisões\n\n## Aprendizados\n\n## Contexto\n`,
              "utf-8"
            );
            agentsCreated++;
          }
        }
      }
    } catch { /* discovery failed — memory files can be created later */ }

    // ── Create conversations directory ─────────────────────────
    const convoDir = path.join(memoryDir, "conversations");
    if (!fs.existsSync(convoDir)) {
      fs.mkdirSync(convoDir, { recursive: true });
    }

    // ── Create vault directory ─────────────────────────────────
    const vaultDir = path.join(memoryDir, "vault");
    if (!fs.existsSync(vaultDir)) {
      fs.mkdirSync(vaultDir, { recursive: true });
    }

    return { ok: true, agentsCreated };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}
