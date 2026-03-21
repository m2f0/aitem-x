import fs from "fs";
import path from "path";

const MEMORY_DIR = path.resolve(process.cwd(), ".memory");
const PROJECT_FILE = "_project.md";

interface MemoryEntry {
  date: string;
  text: string;
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function agentPath(agentId: string): string {
  return path.join(MEMORY_DIR, `${agentId}.md`);
}

function projectPath(): string {
  return path.join(MEMORY_DIR, PROJECT_FILE);
}

function conversationDir(): string {
  return path.join(MEMORY_DIR, "conversations");
}

/**
 * @deprecated Use lib/memory/inject.buildContext() instead.
 * Kept for backward compatibility — will be removed in a future version.
 */
export function loadMemoryBank(agentId: string): string | null {
  const agentFile = agentPath(agentId);
  const projFile = projectPath();

  const parts: string[] = [];

  if (fs.existsSync(projFile)) {
    try {
      parts.push(fs.readFileSync(projFile, "utf-8"));
    } catch { /* skip */ }
  }

  if (fs.existsSync(agentFile)) {
    try {
      parts.push(fs.readFileSync(agentFile, "utf-8"));
    } catch { /* skip */ }
  }

  return parts.length > 0 ? parts.join("\n\n---\n\n") : null;
}

export function appendMemory(agentId: string, section: string, entry: MemoryEntry): void {
  ensureDir(MEMORY_DIR);
  const filePath = agentPath(agentId);

  let content = "";
  if (fs.existsSync(filePath)) {
    content = fs.readFileSync(filePath, "utf-8");
  } else {
    content = `# Memory Bank: ${agentId}\n`;
  }

  const sectionHeader = `## ${section}`;
  const entryLine = `- [${entry.date}] ${entry.text}`;

  if (content.includes(sectionHeader)) {
    content = content.replace(
      sectionHeader,
      `${sectionHeader}\n${entryLine}`
    );
  } else {
    content += `\n\n${sectionHeader}\n${entryLine}`;
  }

  fs.writeFileSync(filePath, content, "utf-8");
}

export function saveConversation(
  agentId: string,
  messages: Array<{ role: string; text: string }>,
  modelId?: string
): void {
  const dir = conversationDir();
  ensureDir(dir);

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filePath = path.join(dir, `${agentId}_${timestamp}.json`);
  const data: Record<string, unknown> = {
    agentId,
    savedAt: new Date().toISOString(),
    messages,
  };
  if (modelId) data.modelId = modelId;
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
}

export function loadLatestConversation(agentId: string): Array<{ role: string; text: string }> | null {
  const dir = conversationDir();
  if (!fs.existsSync(dir)) return null;

  try {
    const files = fs.readdirSync(dir)
      .filter((f) => f.startsWith(`${agentId}_`) && f.endsWith(".json"))
      .sort()
      .reverse();

    if (files.length === 0) return null;

    const content = fs.readFileSync(path.join(dir, files[0]), "utf-8");
    const parsed = JSON.parse(content);
    return parsed.messages ?? null;
  } catch {
    return null;
  }
}

export function loadAllConversations(): Map<string, Array<{ role: string; text: string }>> {
  const dir = conversationDir();
  const result = new Map<string, Array<{ role: string; text: string }>>();
  if (!fs.existsSync(dir)) return result;

  try {
    const files = fs.readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .sort()
      .reverse();

    const seen = new Set<string>();
    for (const file of files) {
      const agentId = file.split("_")[0];
      if (seen.has(agentId)) continue;
      seen.add(agentId);

      try {
        const content = fs.readFileSync(path.join(dir, file), "utf-8");
        const parsed = JSON.parse(content);
        if (parsed.messages?.length > 0) {
          result.set(agentId, parsed.messages);
        }
      } catch { /* skip corrupt files */ }
    }
  } catch { /* skip */ }

  return result;
}

export function initProjectMemory(projectName: string): void {
  ensureDir(MEMORY_DIR);
  const filePath = projectPath();
  if (fs.existsSync(filePath)) return;

  const content = `# Project Memory: ${projectName}

## Stack & Architecture
- Framework: Next.js (App Router) + TypeScript
- UI: Pixel art dashboard com VT323 font
- Agents: BMAD Method framework
- Backend: Cursor Agent CLI para interação com agentes

## Decisões Técnicas

## Preferências do Usuário

## Notas Importantes
`;

  fs.writeFileSync(filePath, content, "utf-8");
}
