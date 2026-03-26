import fs from "fs";
import path from "path";
import { appendEntry } from "@/lib/memory/vault";
import type { VaultCategory } from "@/lib/memory/types";
import { VAULT_CATEGORIES } from "@/lib/memory/types";

const MEMORY_DIR = path.resolve(process.cwd(), ".memory");
const PROJECT_FILE = "_project.md";

type Msg = { role: string; text: string };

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

  // Mirror to vault so the new memory system stays in sync
  const vaultCategory = (VAULT_CATEGORIES as readonly string[]).includes(section)
    ? (section as VaultCategory)
    : "lessons";
  appendEntry(agentId, vaultCategory, entry.text).catch(() => {});
}

/**
 * Save conversation for an agent. Overwrites a single file per agent
 * (no more timestamped proliferation).
 */
export function saveConversation(
  agentId: string,
  messages: Array<{ role: string; text: string }>,
  modelId?: string
): void {
  const dir = conversationDir();
  ensureDir(dir);

  const filePath = path.join(dir, `${agentId}.json`);
  const data: Record<string, unknown> = {
    agentId,
    savedAt: new Date().toISOString(),
    messages,
  };
  if (modelId) data.modelId = modelId;
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
}

function checkpointDir(): string {
  return path.join(MEMORY_DIR, ".vault", "checkpoints");
}

function loadCheckpointMessages(agentId: string): Msg[] | null {
  const filePath = path.join(checkpointDir(), `${agentId}.json`);
  if (!fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    return Array.isArray(parsed.messages) && parsed.messages.length > 0
      ? parsed.messages
      : null;
  } catch {
    return null;
  }
}

function loadConversationFile(agentId: string): Msg[] | null {
  const filePath = path.join(conversationDir(), `${agentId}.json`);
  if (!fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    return Array.isArray(parsed.messages) && parsed.messages.length > 0
      ? parsed.messages
      : null;
  } catch {
    return null;
  }
}

/** Return the most complete conversation: whichever source has more messages wins. */
function bestMessages(agentId: string): Msg[] | null {
  const conv = loadConversationFile(agentId);
  const cp = loadCheckpointMessages(agentId);
  if (!conv && !cp) return null;
  if (!conv) return cp;
  if (!cp) return conv;
  return cp.length >= conv.length ? cp : conv;
}

export function loadLatestConversation(agentId: string): Msg[] | null {
  return bestMessages(agentId);
}

export function loadAllConversations(): Map<string, Msg[]> {
  const result = new Map<string, Msg[]>();
  const seen = new Set<string>();

  // Scan conversation files
  const convDir = conversationDir();
  if (fs.existsSync(convDir)) {
    try {
      for (const file of fs.readdirSync(convDir)) {
        if (file.endsWith(".json") && !file.includes("_")) {
          seen.add(file.replace(".json", ""));
        }
      }
    } catch { /* skip */ }
  }

  // Scan checkpoint files
  const cpDir = checkpointDir();
  if (fs.existsSync(cpDir)) {
    try {
      for (const file of fs.readdirSync(cpDir)) {
        if (file.endsWith(".json")) {
          seen.add(file.replace(".json", ""));
        }
      }
    } catch { /* skip */ }
  }

  // For each agent, pick the best source
  for (const agentId of seen) {
    const msgs = bestMessages(agentId);
    if (msgs && msgs.length > 0) {
      result.set(agentId, msgs);
    }
  }

  return result;
}

// --- Room conversation persistence ---

function roomConversationDir(): string {
  return path.join(conversationDir(), "rooms");
}

export function saveRoomConversations(
  roomData: Record<string, Array<{ role: string; text: string; agentId?: string; targetAgentIds?: string[] }>>
): void {
  const dir = roomConversationDir();
  ensureDir(dir);
  for (const [roomId, msgs] of Object.entries(roomData)) {
    if (!roomId || msgs.length === 0) continue;
    const filePath = path.join(dir, `${roomId}.json`);
    fs.writeFileSync(filePath, JSON.stringify({ roomId, savedAt: new Date().toISOString(), messages: msgs }, null, 2), "utf-8");
  }
}

export function loadAllRoomConversations(): Map<string, Array<{ role: string; text: string; agentId?: string; targetAgentIds?: string[] }>> {
  const result = new Map<string, Array<{ role: string; text: string; agentId?: string; targetAgentIds?: string[] }>>();
  const dir = roomConversationDir();
  if (!fs.existsSync(dir)) return result;
  try {
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith(".json")) continue;
      const filePath = path.join(dir, file);
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      if (Array.isArray(parsed.messages) && parsed.messages.length > 0) {
        const roomId = file.replace(".json", "");
        result.set(roomId, parsed.messages);
      }
    }
  } catch { /* skip */ }
  return result;
}

export function initProjectMemory(projectName: string): void {
  ensureDir(MEMORY_DIR);
  const filePath = projectPath();
  if (fs.existsSync(filePath)) return;

  const content = `# Project Memory: ${projectName}

Contexto compartilhado injetado em todos os agentes a cada nova sessão.
Os agentes devem atualizar este arquivo conforme aprendem sobre o projeto.

## Stack & Architecture
(Preencher com a stack real do projeto após primeira análise)

## Decisões Técnicas

## Preferências do Usuário

## Notas Importantes
`;

  fs.writeFileSync(filePath, content, "utf-8");
}
