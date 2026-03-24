// lib/memory/vault.ts
import fs from "fs";
import path from "path";
import type { VaultEntry, VaultCategory } from "./types";
import { VAULT_CATEGORIES } from "./types";

function memoryDir(): string {
  return process.env.MEMORY_DIR_OVERRIDE ?? path.resolve(process.cwd(), ".memory");
}

function agentDir(agentId: string): string {
  return path.join(memoryDir(), agentId);
}

function categoryPath(agentId: string, category: VaultCategory): string {
  return path.join(agentDir(agentId), `${category}.md`);
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function extractTags(content: string): string[] {
  const matches = content.match(/#(\w+)/g) ?? [];
  return matches.map((t) => t.slice(1));
}

function formatDate(ts: number): string {
  return new Date(ts).toISOString().slice(0, 16);
}

function entriesToMarkdown(entries: VaultEntry[]): string {
  return entries
    .map((e) => {
      const tagStr = e.tags.length > 0 ? ` · ${e.tags.map((t) => `#${t}`).join(" ")}` : "";
      return `<!-- id:${e.id} -->\n## ${e.date}${tagStr}\n\n${e.content}\n\n---`;
    })
    .join("\n\n");
}

function markdownToEntries(agentId: string, category: VaultCategory, content: string): VaultEntry[] {
  const blocks = content.split(/\n---\n?/).filter((b) => b.trim());
  return blocks
    .map((block): VaultEntry | null => {
      const idMatch = block.match(/<!-- id:(\d+) -->/);
      const headerMatch = block.match(/## ([\dT:\-]+)(?: · (.+))?/);
      if (!headerMatch) return null;

      const id = idMatch?.[1] ?? Date.now().toString();
      const date = headerMatch[1];
      const tagLine = headerMatch[2] ?? "";
      const tags = tagLine ? tagLine.match(/#(\w+)/g)?.map((t) => t.slice(1)) ?? [] : [];
      const entryContent = block
        .replace(/<!-- id:\d+ -->/, "")
        .replace(/## [\dT:\-]+(?:\s·\s.+)?/, "")
        .trim();

      return { id, date, content: entryContent, tags, agentId, category };
    })
    .filter((e): e is VaultEntry => e !== null)
    .sort((a, b) => Number(b.id) - Number(a.id));
}

let _lastId = 0;
function uniqueId(): string {
  const now = Date.now();
  _lastId = now > _lastId ? now : _lastId + 1;
  return _lastId.toString();
}

export let writeQueue: Promise<void> = Promise.resolve();

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(fn);
  writeQueue = result.then(
    () => {},
    () => {}
  );
  return result;
}

export async function readCategory(agentId: string, category: VaultCategory): Promise<VaultEntry[]> {
  const filePath = categoryPath(agentId, category);
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, "utf-8");
  return markdownToEntries(agentId, category, content);
}

export async function appendEntry(
  agentId: string,
  category: VaultCategory,
  content: string,
  tags?: string[]
): Promise<VaultEntry> {
  const id = uniqueId();
  const date = formatDate(Number(id));
  const extractedTags = tags ?? extractTags(content);
  const entry: VaultEntry = { id, date, content, tags: extractedTags, agentId, category };

  return enqueue(async () => {
    ensureDir(agentDir(agentId));
    const filePath = categoryPath(agentId, category);
    const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf-8") : "";
    const entries = markdownToEntries(agentId, category, existing);
    entries.unshift(entry);
    fs.writeFileSync(filePath, entriesToMarkdown(entries), "utf-8");

    // Lazy import to avoid circular dep — search module may not exist yet
    try {
      const { updateIndex } = await import("./search");
      await updateIndex(entry);
    } catch {
      // search not available yet — safe to ignore
    }

    return entry;
  });
}

export async function updateEntry(
  agentId: string,
  category: VaultCategory,
  id: string,
  newContent: string
): Promise<void> {
  return enqueue(async () => {
    const filePath = categoryPath(agentId, category);
    if (!fs.existsSync(filePath)) return;
    const existing = fs.readFileSync(filePath, "utf-8");
    const entries = markdownToEntries(agentId, category, existing);
    const idx = entries.findIndex((e) => e.id === id);
    if (idx === -1) return;
    entries[idx] = { ...entries[idx], content: newContent, tags: extractTags(newContent) };
    fs.writeFileSync(filePath, entriesToMarkdown(entries), "utf-8");
  });
}

export async function deleteEntry(
  agentId: string,
  category: VaultCategory,
  id: string
): Promise<void> {
  return enqueue(async () => {
    const filePath = categoryPath(agentId, category);
    if (!fs.existsSync(filePath)) return;
    const existing = fs.readFileSync(filePath, "utf-8");
    const entries = markdownToEntries(agentId, category, existing).filter((e) => e.id !== id);
    fs.writeFileSync(filePath, entriesToMarkdown(entries), "utf-8");

    try {
      const { removeFromIndex } = await import("./search");
      await removeFromIndex(id);
    } catch {
      // search not available — safe to ignore
    }
  });
}

const RESERVED_DIRS = new Set(["conversations", ".vault"]);

export async function listAgents(): Promise<string[]> {
  const dir = memoryDir();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith(".") && !RESERVED_DIRS.has(d.name))
    .map((d) => d.name);
}

export async function getCategoryCounts(agentId: string): Promise<Record<VaultCategory, number>> {
  const counts = Object.fromEntries(VAULT_CATEGORIES.map((c) => [c, 0])) as Record<VaultCategory, number>;
  for (const cat of VAULT_CATEGORIES) {
    const entries = await readCategory(agentId, cat);
    counts[cat] = entries.length;
  }
  return counts;
}
