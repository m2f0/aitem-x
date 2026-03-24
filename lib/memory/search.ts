// lib/memory/search.ts
import MiniSearch from "minisearch";
import fs from "fs";
import path from "path";
import type { VaultEntry, VaultCategory, SearchResult } from "./types";
import { readCategory, writeQueue } from "./vault";
import { VAULT_CATEGORIES } from "./types";

function memoryDir(): string {
  return process.env.MEMORY_DIR_OVERRIDE ?? path.resolve(process.cwd(), ".memory");
}

function indexPath(): string {
  return path.join(memoryDir(), ".vault", "index.json");
}

// Shared options used both in constructor and loadJSON to ensure consistency
const MS_OPTIONS = {
  fields: ["content", "tags"],
  storeFields: ["id", "date", "content", "tags", "agentId", "category"],
  idField: "id",
};

let _ms: MiniSearch | null = null;

function getIndex(): MiniSearch {
  if (!_ms) {
    _ms = new MiniSearch(MS_OPTIONS);
  }
  return _ms;
}

export async function buildIndex(): Promise<void> {
  const iPath = indexPath();
  if (fs.existsSync(iPath)) {
    const raw = fs.readFileSync(iPath, "utf-8");
    _ms = MiniSearch.loadJSON(raw, MS_OPTIONS);
    return;
  }

  // Build from vault files
  _ms = new MiniSearch(MS_OPTIONS);
  const memDir = memoryDir();
  if (!fs.existsSync(memDir)) return;

  const agentDirs = fs.readdirSync(memDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith(".") && d.name !== "conversations")
    .map((d) => d.name);

  for (const agentId of agentDirs) {
    for (const cat of VAULT_CATEGORIES) {
      const entries = await readCategory(agentId, cat);
      for (const entry of entries) {
        const doc = { ...entry, tags: entry.tags.join(" ") };
        if (!_ms.has(entry.id)) {
          _ms.add(doc);
        }
      }
    }
  }

  persistIndex();
}

function persistIndex(): void {
  const iPath = indexPath();
  const dir = path.dirname(iPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (_ms) {
    fs.writeFileSync(iPath, JSON.stringify(_ms), "utf-8");
  }
}

export async function updateIndex(entry: VaultEntry): Promise<void> {
  const ms = getIndex();
  const doc = { ...entry, tags: entry.tags.join(" ") };
  if (ms.has(entry.id)) {
    ms.replace(doc);
  } else {
    ms.add(doc);
  }
  persistIndex();
}

export async function removeFromIndex(id: string): Promise<void> {
  const ms = getIndex();
  if (ms.has(id)) {
    ms.discard(id);
    persistIndex();
  }
}

export interface SearchOptions {
  agentId?: string;
  category?: VaultCategory;
  limit?: number;
}

export async function search(
  query: string,
  options: SearchOptions = {}
): Promise<SearchResult[]> {
  if (getIndex().documentCount === 0) {
    await buildIndex();
  }
  const ms = getIndex(); // re-read after potential buildIndex reassignment

  const raw = ms.search(query, { fuzzy: 0.2, prefix: true });
  let results = raw.map((r) => {
    const entry: VaultEntry = {
      id: r.id as string,
      date: r.date as string,
      content: r.content as string,
      tags: typeof r.tags === "string" ? r.tags.split(" ").filter(Boolean) : (r.tags as string[]),
      agentId: r.agentId as string,
      category: r.category as VaultCategory,
    };
    const snippet = buildSnippet(entry.content, query);
    return { entry, score: r.score, snippet };
  });

  if (options.agentId) {
    results = results.filter((r) => r.entry.agentId === options.agentId);
  }
  if (options.category) {
    results = results.filter((r) => r.entry.category === options.category);
  }

  return results.slice(0, options.limit ?? 10);
}

function buildSnippet(content: string, query: string): string {
  const lower = content.toLowerCase();
  const words = query.toLowerCase().split(/\s+/);
  let best = 0;
  for (const word of words) {
    const idx = lower.indexOf(word);
    if (idx !== -1) {
      best = idx;
      break;
    }
  }
  const start = Math.max(0, best - 30);
  const end = Math.min(content.length, start + 120);
  return content.slice(start, end).trim();
}

// Export writeQueue reference for external serialization if needed
export { writeQueue };
