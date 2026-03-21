/**
 * Model configuration for Cursor Agent CLI.
 * Use --model <id> when invoking the CLI.
 */

export const BRIDGE_MODEL_ID = "cursor-bridge" as const;
export const ACP_MODEL_PREFIX = "acp:" as const;

export function isAcpModel(id: string): boolean {
  return id === BRIDGE_MODEL_ID || id.startsWith(ACP_MODEL_PREFIX);
}

export function getAcpModelSlug(id: string): string | undefined {
  if (id.startsWith(ACP_MODEL_PREFIX)) return id.slice(ACP_MODEL_PREFIX.length);
  return undefined;
}

export function makeAcpModelId(slug: string): string {
  return `${ACP_MODEL_PREFIX}${slug}`;
}

export const MODEL_OPTIONS = [
  { id: "", label: "Padrão (Auto)" },
  // Cursor ACP (Agent Client Protocol) — sub-models loaded dynamically
  { id: BRIDGE_MODEL_ID, label: "Cursor ACP", isSubmenu: true },
  // Cursor
  { id: "composer-2", label: "Composer 2" },
  { id: "composer-2-fast", label: "Composer 2 Fast" },
  // Claude
  { id: "claude-4.6-opus-high-thinking", label: "Opus 4.6 Thinking" },
  { id: "claude-4.6-sonnet-medium-thinking", label: "Sonnet 4.6 Thinking" },
  { id: "claude-4.5-opus-high-thinking", label: "Opus 4.5 Thinking" },
  { id: "claude-4.5-sonnet-thinking", label: "Sonnet 4.5 Thinking" },
  // OpenAI
  { id: "gpt-5.4-medium", label: "GPT-5.4" },
  { id: "gpt-5.4-mini-medium", label: "GPT-5.4 Mini" },
  { id: "gpt-5.2", label: "GPT-5.2" },
  // Google
  { id: "gemini-3.1-pro", label: "Gemini 3.1 Pro" },
  { id: "gemini-3-flash", label: "Gemini 3 Flash" },
  // xAI
  { id: "grok-4-20-thinking", label: "Grok 4.20 Thinking" },
  // Moonshot
  { id: "kimi-k2.5", label: "Kimi K2.5" },
] as const;

export type ModelId = (typeof MODEL_OPTIONS)[number]["id"];

const VALID_IDS = new Set<string>(MODEL_OPTIONS.map((o) => o.id));

export const STORAGE_KEY = "aiteam-model";

export function isValidModelId(id: string): boolean {
  return VALID_IDS.has(id) || id.startsWith(ACP_MODEL_PREFIX);
}

export function getStoredModel(): string {
  if (typeof window === "undefined") return "";
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v && !isValidModelId(v)) {
      localStorage.removeItem(STORAGE_KEY);
      return "";
    }
    return v ?? "";
  } catch {
    return "";
  }
}

export function setStoredModel(modelId: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, modelId);
  } catch { /* ignore */ }
}
