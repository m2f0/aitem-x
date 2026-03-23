// lib/memory/session.ts
import fs from "fs";
import path from "path";
import type { ConversationMessage, Checkpoint } from "./types";
import { appendEntry } from "./vault";

const SEVEN_DAYS_MS = 7 * 24 * 3_600_000;

function memoryDir(): string {
  return process.env.MEMORY_DIR_OVERRIDE ?? path.resolve(process.cwd(), ".memory");
}

function checkpointPath(agentId: string): string {
  return path.join(memoryDir(), ".vault", "checkpoints", `${agentId}.json`);
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export async function checkpoint(
  agentId: string,
  messages: ConversationMessage[],
  chatId?: string,
  modelId?: string
): Promise<void> {
  const cp: Checkpoint = {
    agentId,
    savedAt: Date.now(),
    messages: messages.slice(-50), // últimas 50 mensagens
    chatId,
    ...(modelId ? { modelId } : {}),
  };
  const filePath = checkpointPath(agentId);
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(cp, null, 2), "utf-8");
}

export async function recover(agentId: string): Promise<Checkpoint | null> {
  const filePath = checkpointPath(agentId);
  if (!fs.existsSync(filePath)) return null;

  try {
    const cp: Checkpoint = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    if (Date.now() - cp.savedAt < SEVEN_DAYS_MS) {
      return cp;
    }
    return null;
  } catch {
    return null;
  }
}

export async function sleep(
  agentId: string,
  messages: ConversationMessage[],
  summary: string
): Promise<void> {
  // Salvar handoff
  await appendEntry(agentId, "handoffs", summary);
  // Checkpoint final
  await checkpoint(agentId, messages);
}
