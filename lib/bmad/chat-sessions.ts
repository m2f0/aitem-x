import fs from "fs";
import path from "path";

const SESSIONS_PATH = path.resolve(process.cwd(), "docs/chat-sessions.json");

function load(): Record<string, string> {
  try {
    if (!fs.existsSync(SESSIONS_PATH)) return {};
    return JSON.parse(fs.readFileSync(SESSIONS_PATH, "utf-8"));
  } catch {
    return {};
  }
}

function save(sessions: Record<string, string>): void {
  const dir = path.dirname(SESSIONS_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(SESSIONS_PATH, JSON.stringify(sessions, null, 2), "utf-8");
}

export function getChatId(agentId: string): string | null {
  return load()[agentId] ?? null;
}

export function setChatId(agentId: string, chatId: string): void {
  const sessions = load();
  sessions[agentId] = chatId;
  save(sessions);
}

export function clearChatId(agentId: string): void {
  const sessions = load();
  delete sessions[agentId];
  save(sessions);
}

export function clearAllChats(): void {
  save({});
}
