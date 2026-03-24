// lib/memory/compact.ts
import fs from "fs";
import path from "path";
import type { VaultCategory, Checkpoint, CompactionResult } from "./types";
import { VAULT_CATEGORIES } from "./types";
import { readCategory, appendEntry, listAgents } from "./vault";

const SEVEN_DAYS_MS = 7 * 24 * 3_600_000;
const MAX_CONVERSATION_MESSAGES = 20;
const MAX_VAULT_ENTRIES_PER_CATEGORY = 30;
const KEEP_VAULT_ENTRIES = 20;

function memoryDir(): string {
  return process.env.MEMORY_DIR_OVERRIDE ?? path.resolve(process.cwd(), ".memory");
}

function compactLogPath(): string {
  return path.join(memoryDir(), ".vault", "compact-log.json");
}

// ── Step A: Stale checkpoint cleanup ─────────────────────────────────

function cleanStaleCheckpoints(): number {
  const cpDir = path.join(memoryDir(), ".vault", "checkpoints");
  if (!fs.existsSync(cpDir)) return 0;

  let cleaned = 0;
  const now = Date.now();

  for (const file of fs.readdirSync(cpDir)) {
    if (!file.endsWith(".json")) continue;
    const filePath = path.join(cpDir, file);
    try {
      const cp: Checkpoint = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      if (now - cp.savedAt > SEVEN_DAYS_MS) {
        fs.unlinkSync(filePath);
        cleaned++;
      }
    } catch {
      // Corrupted checkpoint — remove it
      try { fs.unlinkSync(filePath); cleaned++; } catch { /* ignore */ }
    }
  }

  return cleaned;
}

// ── Step B: Conversation trimming with heuristic extraction ──────────

const DECISION_PATTERNS = [
  /\bdecidimos\b/i, /\bdecidi\b/i, /\bdecisão\s+(foi|tomada|de)\b/i,
  /\bchose\s+to\b/i, /\bwill\s+use\b/i, /\bgoing\s+with\b/i,
  /\boptamos\s+por\b/i, /\badotamos\b/i, /\bvamos\s+usar\b/i,
  /\bwent\s+with\b/i, /\bsettled\s+on\b/i, /\bwe\s+decided\b/i,
  /\bwe\s+chose\b/i, /\bconclusion:/i, /\bconclusão:/i,
  /\brecomenda[çc]/i, /\brecommend/i, /\bsugest[aã]o/i, /\bsuggest/i,
  /\bpropon/i, /\bpropose/i, /\babordagem/i, /\bapproach:/i,
];

const LESSON_PATTERNS = [
  /\bwe\s+learned\b/i, /\blesson:/i, /\bnote:/i,
  /\baprendemos\b/i, /\blição\b/i, /\binsight:/i,
  /\bdescoberta:/i, /\bobservação:/i, /\bobservacao:/i,
  /\bimportante:/i, /\bimportant:/i, /\btakeaway/i,
  /\brisco/i, /\brisk:/i, /\bgap/i, /\bmelhoria/i,
  /\bimprovement/i, /\bponto\s+(forte|fraco)/i,
  /\bstack\s+principal/i, /\barquitetura/i, /\barchitecture:/i,
];

function matchesAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(text));
}

export function extractInsights(
  messages: Array<{ role: string; text: string }>,
): { decisions: string[]; lessons: string[] } {
  const decisions: string[] = [];
  const lessons: string[] = [];

  for (const msg of messages) {
    if (msg.role !== "agent") continue;
    const lines = msg.text.split("\n").filter((l) => l.trim().length > 15);
    for (const line of lines) {
      const trimmed = line.trim();
      if (matchesAny(trimmed, DECISION_PATTERNS) && decisions.length < 10) {
        decisions.push(trimmed.slice(0, 300));
      } else if (matchesAny(trimmed, LESSON_PATTERNS) && lessons.length < 10) {
        lessons.push(trimmed.slice(0, 300));
      }
    }
  }

  return { decisions, lessons };
}

function processedMarkPath(): string {
  return path.join(memoryDir(), ".vault", "processed-conversations.json");
}

function loadProcessedSet(): Set<string> {
  const p = processedMarkPath();
  if (!fs.existsSync(p)) return new Set();
  try {
    const data = JSON.parse(fs.readFileSync(p, "utf-8"));
    return new Set(Array.isArray(data) ? data : []);
  } catch { return new Set(); }
}

function saveProcessedSet(s: Set<string>): void {
  const p = processedMarkPath();
  const dir = path.dirname(p);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(p, JSON.stringify([...s]), "utf-8");
}

async function extractAndTrimConversations(): Promise<number> {
  const convDir = path.join(memoryDir(), "conversations");
  if (!fs.existsSync(convDir)) return 0;

  const processed = loadProcessedSet();
  let affected = 0;

  for (const file of fs.readdirSync(convDir)) {
    if (!file.endsWith(".json") || file.startsWith(".")) continue;
    const filePath = path.join(convDir, file);

    try {
      const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      const messages: Array<{ role: string; text: string }> = data.messages;
      if (!Array.isArray(messages) || messages.length < 2) continue;

      const agentId = data.agentId ?? file.replace(".json", "");

      // Build a fingerprint: agentId + message count at time of processing
      const fingerprint = `${agentId}:${messages.length}`;
      const needsExtraction = !processed.has(fingerprint);
      const needsTrim = messages.length > MAX_CONVERSATION_MESSAGES;

      if (!needsExtraction && !needsTrim) continue;

      // Extract insights from the full conversation (or just the old part if trimming)
      const extractFrom = needsTrim
        ? messages.slice(0, messages.length - MAX_CONVERSATION_MESSAGES)
        : messages;

      if (needsExtraction) {
        const { decisions, lessons } = extractInsights(extractFrom);

        if (decisions.length > 0) {
          await appendEntry(agentId, "decisions", decisions.map((d) => `- ${d}`).join("\n"), ["compacted", "auto-extract"]);
        }
        if (lessons.length > 0) {
          await appendEntry(agentId, "lessons", lessons.map((l) => `- ${l}`).join("\n"), ["compacted", "auto-extract"]);
        }
      }

      if (needsTrim) {
        const oldMessages = messages.slice(0, messages.length - MAX_CONVERSATION_MESSAGES);
        const agentMsgs = oldMessages.filter((m) => m.role === "agent");
        if (agentMsgs.length > 0) {
          const preview = agentMsgs
            .slice(-3)
            .map((m) => m.text.slice(0, 150).replace(/\n/g, " "))
            .join("\n- ");
          await appendEntry(agentId, "handoffs", `Session compacted (${oldMessages.length} msgs removed):\n- ${preview}`, ["compacted", "auto-handoff"]);
        }
        data.messages = messages.slice(-MAX_CONVERSATION_MESSAGES);
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
      }

      // Mark as processed with current message count
      const newCount = needsTrim ? MAX_CONVERSATION_MESSAGES : messages.length;
      processed.add(`${agentId}:${newCount}`);
      affected++;
    } catch {
      // Skip corrupted files
    }
  }

  saveProcessedSet(processed);
  return affected;
}

// ── Step C: Vault category capping ───────────────────────────────────

async function capVaultEntries(): Promise<number> {
  const agents = await listAgents();
  let merged = 0;

  for (const agentId of agents) {
    for (const category of VAULT_CATEGORIES) {
      const entries = await readCategory(agentId, category);
      if (entries.length <= MAX_VAULT_ENTRIES_PER_CATEGORY) continue;

      // entries are sorted newest-first by readCategory
      const keep = entries.slice(0, KEEP_VAULT_ENTRIES);
      const old = entries.slice(KEEP_VAULT_ENTRIES);

      const mergedContent = old
        .map((e) => `- [${e.date}] ${e.content.slice(0, 200).replace(/\n/g, " ")}`)
        .join("\n");

      // Rewrite the category file with kept entries + one merged entry
      const dir = path.join(memoryDir(), agentId);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      // Append the compacted summary as a new entry, then rewrite
      await appendEntry(agentId, category, `Compacted ${old.length} older entries:\n${mergedContent}`, ["compacted"]);

      // Re-read and trim to KEEP + 1 (the new compacted entry is now at top)
      const updated = await readCategory(agentId, category);
      const final = updated.slice(0, KEEP_VAULT_ENTRIES + 1);
      const filePath = path.join(dir, `${category}.md`);

      // Rewrite directly — we need the internal format
      const formatted = final
        .map((e) => {
          const tagStr = e.tags.length > 0 ? ` · ${e.tags.map((t) => `#${t}`).join(" ")}` : "";
          return `<!-- id:${e.id} -->\n## ${e.date}${tagStr}\n\n${e.content}\n\n---`;
        })
        .join("\n\n");
      fs.writeFileSync(filePath, formatted, "utf-8");

      merged += old.length;
    }
  }

  return merged;
}

// ── Step D: Search index rebuild ─────────────────────────────────────

async function rebuildSearchIndex(): Promise<boolean> {
  try {
    const iPath = path.join(memoryDir(), ".vault", "index.json");
    if (fs.existsSync(iPath)) fs.unlinkSync(iPath);
    const { buildIndex } = await import("./search");
    await buildIndex();
    return true;
  } catch {
    return false;
  }
}

// ── Step E: Legacy file cleanup ──────────────────────────────────────

function cleanLegacyFiles(): number {
  const dir = memoryDir();
  if (!fs.existsSync(dir)) return 0;

  let cleaned = 0;
  const files = fs.readdirSync(dir);

  for (const file of files) {
    const filePath = path.join(dir, file);

    // Remove .bak files from migration
    if (file.endsWith(".md.bak")) {
      try { fs.unlinkSync(filePath); cleaned++; } catch { /* ignore */ }
      continue;
    }

    // Remove flat agent .md files if they have a vault dir OR are empty stubs
    if (file.endsWith(".md") && !file.startsWith("_") && !file.startsWith(".")) {
      const agentId = file.replace(".md", "");
      const vaultDir = path.join(dir, agentId);
      const hasVault = fs.existsSync(vaultDir) && fs.statSync(vaultDir).isDirectory();
      const fileSize = fs.statSync(filePath).size;
      const isEmptyStub = fileSize < 200;
      if (hasVault || isEmptyStub) {
        try { fs.unlinkSync(filePath); cleaned++; } catch { /* ignore */ }
      }
    }
  }

  return cleaned;
}

// ── Main entry point ─────────────────────────────────────────────────

export async function runCompaction(): Promise<CompactionResult> {
  const checkpointsCleaned = cleanStaleCheckpoints();
  const conversationsTrimmed = await extractAndTrimConversations();
  const vaultEntriesMerged = await capVaultEntries();
  const indexRebuilt = await rebuildSearchIndex();
  const legacyFilesCleaned = cleanLegacyFiles();

  const result: CompactionResult = {
    timestamp: new Date().toISOString(),
    checkpointsCleaned,
    conversationsTrimmed,
    vaultEntriesMerged,
    indexRebuilt,
    legacyFilesCleaned,
  };

  // Persist log for GET status endpoint
  try {
    const logDir = path.dirname(compactLogPath());
    if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
    fs.writeFileSync(compactLogPath(), JSON.stringify(result, null, 2), "utf-8");
  } catch { /* non-critical */ }

  return result;
}

export function getLastCompaction(): CompactionResult | null {
  const logPath = compactLogPath();
  if (!fs.existsSync(logPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(logPath, "utf-8"));
  } catch {
    return null;
  }
}
